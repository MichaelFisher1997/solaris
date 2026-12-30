import * as T from 'three'
import { asset } from '../assets'
import { AU, Body, axialTilt, source, spinAngle } from '../system'

// Textures are stored in display space. The custom surface shader also emits display RGB.
export class Maps {
  private loader = new T.TextureLoader()
  private loaded = new Map<string, T.Texture>()
  get(name: string, full = false) {
    const url = '/maps/' + name + (name === 'rings' ? '.png' : (full ? '' : '-sm') + '.webp')
    if (!this.loaded.has(url)) {
      const map = this.loader.load(asset(url))
      map.wrapS = T.RepeatWrapping
      map.anisotropy = 4
      this.loaded.set(url, map)
    }
    return this.loaded.get(url)!
  }
  dispose() {
    this.loaded.forEach((t) => t.dispose())
  }
}

const vertexShader = `
  varying vec2 vUv;
  varying vec3 local,normalV,toCamera;
  void main(){
    vUv=uv;
    local=position;
    normalV=normalMatrix*normal;
    vec4 p=modelViewMatrix*vec4(position,1.);
    toCamera=-p.xyz;
    gl_Position=projectionMatrix*p;
  }
`
const surface = `
  varying vec2 vUv;
  varying vec3 local,normalV,toCamera;
  uniform sampler2D albedo,nightMap,clouds,rings;
  uniform float seconds,days,overview,rim,gas;
  uniform vec3 lightDir,lightLocal,tint,blocker;
  uniform float blockerSize,solarAngle;
  void main(){
    vec3 n=normalize(normalV),view=normalize(toCamera),L=normalize(lightDir);
    float edge=1.-max(0.,dot(n,view));
    vec2 uv=vUv;
    #ifdef SUN
      vec2 turbulence=texture2D(albedo,uv*vec2(2.,1.)+vec2(seconds*.006,0.)).rg;
      uv+=.012*sin(turbulence*9.+seconds*.58);
      float hot=texture2D(albedo,uv).g;
      float detail=texture2D(albedo,uv*vec2(4.,3.)-seconds*.002).g;
      vec3 fire=vec3(1.,.22+.58*hot+.26*detail,.015+.24*hot*hot+.06*detail);
      gl_FragColor=vec4(fire+vec3(.21,.29,.22)*pow(edge,2.)+vec3(.14,.08,.01)*overview,1.);
      return;
    #endif
    uv.x+=gas*(.003*sin(uv.y*61.+days*.24)+.0014*sin(uv.y*147.-days*.51));
    vec3 color=texture2D(albedo,uv).rgb;
    float d=dot(n,L);
    vec3 emission=vec3(0.);
    #ifdef MARS
      // A slowly migrating veil of dust above the albedo map.
      float dust=texture2D(clouds,uv+vec2(fract(days*.025),.01*sin(uv.x*25.))).r;
      color=mix(color,vec3(.98,.64,.39),dust*.22);
    #endif
    #ifdef EARTH
      float water=smoothstep(.03,.14,color.b-color.r);
      color=mix(color,color*vec3(.74,1.07,1.27),water);
      float cloud=texture2D(clouds,vUv+vec2(fract(days*.032),0.)).r;
      color=mix(color,vec3(1.),min(1.,1.35*cloud));
      color+=vec3(.52,.56,.58)*water*pow(max(0.,dot(reflect(-L,n),view)),90.);
      emission=texture2D(nightMap,vUv).rgb*vec3(1.34,1.16,.93)*(1.-smoothstep(-.17,.09,d));
    #endif
    #ifdef MOON
      color*=mix(vec3(1.),tint*1.4,.52);
    #endif
    float shadow=1.;
    if(blockerSize>0.){
      vec3 delta=blocker-local;
      float along=dot(delta,lightLocal);
      if(along>0.){
        float r=length(delta-along*lightLocal);
        float penumbra=along*solarAngle;
        shadow=mix(.045,1.,smoothstep(max(0.,blockerSize-penumbra),blockerSize+penumbra,r));
      }
    }
    #ifdef SATURN
      float t=-local.y/lightLocal.y;
      float radius=length(local+lightLocal*t);
      if(t>0.&&radius>1.16&&radius<2.37)
        shadow*=1.-.68*texture2D(rings,vec2((radius-1.16)/1.21,.5)).a;
    #endif
    float daylight=pow(max(0.,d),.48);
    float ambient=mix(.045,.18,overview);
    vec3 lit=color*(ambient+(1.13-ambient)*daylight*shadow)+emission;
    lit+=rim*tint*pow(edge,3.)*(.11+.96*smoothstep(-.38,.6,d));
    gl_FragColor=vec4(lit,1.);
  }
`

export class Planet {
  group = new T.Group()
  model = new T.Group()
  surface: T.Mesh<T.SphereGeometry, T.ShaderMaterial>
  ring?: T.Mesh<T.RingGeometry, T.ShaderMaterial>
  glow?: T.Sprite
  tail?: T.Mesh<T.ConeGeometry, T.ShaderMaterial>
  prominences?: T.LineSegments<T.BufferGeometry, T.ShaderMaterial>
  body: Body
  maps: Maps
  constructor(body: Body, maps: Maps, geometry: T.SphereGeometry) {
    this.body = body
    this.maps = maps
    const { name, color } = body
    const defines: Record<string, number> = {}
    if (['Sun', 'Earth', 'Saturn', 'Mars'].includes(name)) defines[name.toUpperCase()] = 1
    if (body.parent) defines.MOON = 1
    const shader = new T.ShaderMaterial({
      vertexShader,
      fragmentShader: surface,
      defines,
      uniforms: {
        albedo: { value: maps.get(source(body)) },
        nightMap: { value: maps.get('earth_nightmap') },
        clouds: { value: maps.get('earth_clouds') },
        rings: { value: maps.get('rings') },
        days: { value: 0 },
        seconds: { value: 0 },
        overview: { value: 1 },
        lightDir: { value: new T.Vector3() },
        lightLocal: { value: new T.Vector3() },
        blocker: { value: new T.Vector3() },
        blockerSize: { value: 0 },
        solarAngle: { value: 0 },
        gas: { value: ['Jupiter', 'Saturn', 'Neptune', 'Venus'].includes(name) ? 1 : 0 },
        tint: { value: new T.Color(color).convertLinearToSRGB() },
        rim: { value: name === 'Earth' ? 1.05 : body.kind.includes('giant') ? 0.46 : 0.17 },
      },
    })
    this.surface = new T.Mesh(geometry, shader)
    this.group.add(this.model)
    this.model.add(this.surface)
    this.model.rotation.copy(axialTilt(body))
    if (name === 'Saturn' || name === 'Uranus') {
      const ringMaterial = new T.ShaderMaterial({
        uniforms: {
          rings: shader.uniforms.rings,
          light: { value: new T.Vector3() },
          opacity: { value: name === 'Saturn' ? 1 : 0.066 },
        },
        side: T.DoubleSide,
        transparent: true,
        depthWrite: false,
        vertexShader,
        fragmentShader: `uniform sampler2D rings; uniform vec3 light; uniform float opacity;
          varying vec3 local;
          void main(){
            vec4 stripe=texture2D(rings,vec2((length(local)-1.16)/1.21,.5));
            float k=dot(-local,light);
            float shade=k>0.?mix(.14,1.,smoothstep(.96,1.02,length(local+light*k))):1.;
            gl_FragColor=vec4(stripe.rgb*vec3(1.56,1.52,1.44)*shade,stripe.a*opacity);
          }`,
      })
      this.ring = new T.Mesh(new T.RingGeometry(1.16, 2.37, 224), ringMaterial)
      this.ring.rotation.x = -Math.PI / 2
      this.model.add(this.ring)
    }
    if (name === 'Sun' || name === 'Earth') {
      const sun = name === 'Sun'
      const texture = maps.get(sun ? 'corona' : 'halo', true)
      texture.colorSpace = T.SRGBColorSpace
      this.glow = new T.Sprite(
        new T.SpriteMaterial({
          map: texture,
          blending: T.AdditiveBlending,
          depthWrite: false,
          transparent: true,
        }),
      )
      this.glow.scale.setScalar(sun ? 14 : 2.45)
      this.glow.renderOrder = 2
      this.group.add(this.glow)
    }
    if (name === 'Sun') {
      // Filaments trace expanding arcs of plasma anchored at two points on the Sun.
      const arcs: number[] = []
      for (let i = 0; i < 44; i++)
        for (let strand = 0; strand < 12; strand++)
          for (let j = 0; j < 36; j++) {
            arcs.push(i, strand, j / 36, i, strand, (j + 1) / 36)
          }
      const paths = new T.BufferGeometry()
      paths.setAttribute('position', new T.Float32BufferAttribute(arcs, 3))
      this.prominences = new T.LineSegments(
        paths,
        new T.ShaderMaterial({
          depthWrite: false,
          transparent: true,
          blending: T.AdditiveBlending,
          uniforms: { seconds: shader.uniforms.seconds },
          vertexShader: `uniform float seconds;varying float power;
          void main(){
            float i=position.x,j=position.y,t=position.z;
            float life=.5+.5*sin(seconds*.63+12.3*i);
            float angle=2.4*i+(.082+j*.0015)*cos(t*3.14159);
            float r=.992+(.05+.105*life)*sin(t*3.14159)+.006*sin(j*9.+t*18.+seconds);
            float latitude=.62*sin(i*1.35)+.008*sin(j+t*9.);
            vec3 p=r*vec3(cos(angle)*cos(latitude),sin(latitude),sin(angle)*cos(latitude));
            power=life*.28;
            gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
          }`,
          fragmentShader: `varying float power;void main(){gl_FragColor=vec4(1.,.18,.01,power);}`,
        }),
      )
      this.prominences.frustumCulled = false
      this.surface.add(this.prominences)
    }
    if (body.kind === 'Periodic comet') {
      this.tail = new T.Mesh(
        new T.ConeGeometry(0.17, 1, 32, 1, true),
        new T.ShaderMaterial({
          vertexShader,
          fragmentShader: `varying vec2 vUv;void main(){gl_FragColor=vec4(.36,.71,1.,.27*pow(vUv.y,2.));}`,
          blending: T.AdditiveBlending,
          transparent: true,
          depthWrite: false,
          side: T.DoubleSide,
        }),
      )
      this.group.add(this.tail)
      this.surface.scale.set(0.8, 0.72, 1.4)
    }
    if (name === 'Haumea') this.surface.scale.set(1.4, 0.68, 0.91)
  }
  update(
    camera: T.Camera,
    real: T.Vector3,
    pixels: number,
    days: number,
    seconds: number,
    atlas: number,
    occluder?: { v: T.Vector3; r: number },
  ) {
    const u = this.surface.material.uniforms,
      b = this.body
    if (this.prominences) this.prominences.visible = pixels > 65
    if (pixels > 40) {
      for (const [key, name] of [
        ['albedo', source(b)],
        ...(b.name === 'Earth'
          ? [
              ['nightMap', 'earth_nightmap'],
              ['clouds', 'earth_clouds'],
            ]
          : []),
      ]) {
        const texture = this.maps.get(name, true)
        if (texture.image) u[key].value = texture
      }
    }
    this.surface.rotation.y = spinAngle(b, days)
    u.days.value = days
    u.seconds.value = seconds
    u.overview.value = atlas
    const toSun = real.clone().negate().normalize()
    const local = this.model.quaternion.clone().multiply(this.surface.quaternion).invert()
    u.lightLocal.value.copy(toSun).applyQuaternion(local)
    if (this.ring)
      this.ring.material.uniforms.light.value
        .copy(toSun)
        .applyQuaternion(this.model.quaternion.clone().multiply(this.ring.quaternion).invert())
    if (this.tail) {
      const length = Math.min(32, 32 / Math.max(0.65, real.length() * 0.5))
      this.tail.scale.setScalar(length)
      this.tail.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), toSun)
      this.tail.position.copy(toSun).multiplyScalar(-length / 2)
    }
    u.lightDir.value.copy(toSun).transformDirection(camera.matrixWorldInverse)
    // Soft fill for enlarged atlas models, while retaining the sunward terminator.
    u.lightDir.value.lerp(new T.Vector3(-0.47, 0.52, 0.95), 0.65 * atlas)
    u.blockerSize.value = 0
    if (occluder && atlas === 0) {
      u.blocker.value
        .copy(occluder.v)
        .multiplyScalar(AU / b.radius)
        .applyQuaternion(local)
      u.blockerSize.value = occluder.r / b.radius
      u.solarAngle.value = 0.00465 / real.length()
    }
    if (this.glow && b.name === 'Sun') {
      this.glow.material.opacity = 0.93 + 0.055 * Math.sin(seconds * 1.74)
      // Keep a point-spread halo on the light source even when its disc is subpixel.
      this.glow.scale.setScalar(14 * Math.max(1, 2.6 / pixels))
    }
  }
}
