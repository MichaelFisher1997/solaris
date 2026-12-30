import * as T from 'three'
import { Body, deg, elements, period, position, tau } from '../system'
import { Maps } from './planets'

function sequence(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}

export class Sky {
  scene = new T.Scene()
  camera = new T.PerspectiveCamera(58, 1, 0.1, 500)
  constructor(maps: Maps) {
    const sky = new T.Mesh(
      new T.SphereGeometry(150, 80, 54),
      new T.ShaderMaterial({
        side: T.BackSide,
        depthWrite: false,
        uniforms: { sky: { value: maps.get('sky', true) } },
        vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `uniform sampler2D sky; varying vec2 vUv;
        void main(){vec3 c=texture2D(sky,vUv).rgb;
          gl_FragColor=vec4(vec3(.009,.017,.036)+c*vec3(.56,.65,.76),1.);}`,
      }),
    )
    sky.rotation.set(3.049, 0.847, 2.496)
    this.scene.add(sky)
    const rand = sequence(173)
    const p = [],
      colors = []
    for (let i = 0; i < 26000; i++) {
      const theta = rand() * tau,
        y = rand() * 2 - 1,
        r = Math.sqrt(1 - y * y)
      p.push(r * Math.cos(theta) * 100, y * 100, r * Math.sin(theta) * 100)
      const value = 0.04 + rand() ** 4 * 0.94
      colors.push(value * (0.75 + rand() * 0.37), value * 0.9, value * (0.85 + rand() * 0.42))
    }
    const points = new T.BufferGeometry()
    points.setAttribute('position', new T.Float32BufferAttribute(p, 3))
    points.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    this.scene.add(
      new T.Points(
        points,
        new T.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: T.AdditiveBlending,
          vertexShader: `attribute vec3 color; varying vec3 vColor;
        void main(){vColor=color;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_PointSize=(1.35+3.25*pow(color.g,8.))*${Math.min(devicePixelRatio, 2).toFixed(2)};}`,
          fragmentShader: `varying vec3 vColor;void main(){
        float d=length(gl_PointCoord-.5)*2.;
        gl_FragColor=vec4(vColor,1.-smoothstep(.0,1.,d));}`,
        }),
      ),
    )
  }
  draw(renderer: T.WebGLRenderer, camera: T.PerspectiveCamera) {
    this.camera.aspect = camera.aspect
    this.camera.quaternion.copy(camera.quaternion)
    this.camera.updateProjectionMatrix()
    renderer.render(this.scene, this.camera)
  }
}

export class Track {
  line = new T.LineLoop(
    new T.BufferGeometry(),
    new T.LineBasicMaterial({ transparent: true, depthWrite: false }),
  )
  trail = new T.Line(
    new T.BufferGeometry(),
    new T.LineBasicMaterial({
      transparent: true,
      vertexColors: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  )
  private lastDay = -Infinity
  private lastTrail = -Infinity
  private direction = 0
  constructor(public body: Body) {
    const colors = []
    for (let i = 0; i <= 84; i++)
      colors.push(...new T.Color(body.color).multiplyScalar((1 - i / 84) ** 2 * 0.94).toArray())
    this.trail.geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  }
  update(
    ms: number,
    scale: number,
    origin: T.Vector3,
    selected: boolean,
    lines: boolean,
    trails: boolean,
    direction: number,
  ) {
    const b = this.body
    this.line.visible = lines
    this.trail.visible = trails
    if (!lines && !trails) return
    if (Math.abs(ms - this.lastDay) > 86400000 * 40) {
      this.lastDay = ms
      const el = elements(b, ms)
      this.line.geometry.setFromPoints(Array.from({ length: 384 }, (_, i) => position(el, (tau * i) / 384)))
      this.line.geometry.computeBoundingSphere()
    }
    this.line.material.color.set(selected ? '#7dc5ff' : '#acbace')
    this.line.material.opacity = selected ? 0.76 : 0.4
    if (
      trails &&
      (this.direction !== direction || Math.abs(ms - this.lastTrail) > (period(b) * 86400000) / 2800)
    ) {
      this.lastTrail = ms
      this.direction = direction
      const el = elements(b, ms)
      this.trail.geometry.setFromPoints(
        Array.from({ length: 85 }, (_, i) => {
          const a = [...el] as typeof el
          a[3] -= direction * i * 0.81
          return position(a)
        }),
      )
      this.trail.geometry.computeBoundingSphere()
    }
    for (const item of [this.line, this.trail]) {
      item.scale.setScalar(scale)
      item.position.copy(origin).negate()
    }
  }
}

export class Belt {
  private center = new T.Vector3()
  dust: T.Points<T.BufferGeometry, T.ShaderMaterial>
  rocks: T.InstancedMesh
  constructor(readonly outer: boolean) {
    const rand = sequence(outer ? 8 : 33)
    const data = [],
      colors = []
    for (let i = 0; i < (outer ? 6500 : 12500); i++) {
      const spread = (rand() + rand() + rand()) / 3 - 0.5
      const r = outer ? 40 + spread * 26 : 2.73 + spread * 1.2
      const angle = rand() * tau,
        tilt = (rand() + rand() - 1) * (outer ? 0.23 : 0.055)
      data.push(r, angle, tilt)
      const c = rand() ** 2 * 0.7 + 0.08
      colors.push(c, c * 0.95, c * 0.91)
    }
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(data, 3))
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    this.dust = new T.Points(
      geometry,
      new T.ShaderMaterial({
        uniforms: {
          days: { value: 0 },
          scale: { value: 1 },
          atlas: { value: 0 },
          px: { value: Math.min(devicePixelRatio, 2) },
        },
        transparent: true,
        depthWrite: false,
        vertexShader: `uniform float days,scale,atlas,px;
        attribute vec3 color; varying vec3 shade;
        void main(){
          float r=position.x;
          float theta=position.y+days*.0172021/pow(r,1.5);
          float compressed=${outer ? '0.696+(r-40.)*.009' : '.311+(r-2.73)*.035'};
          float radius=mix(r*scale,compressed*65.,atlas);
          vec3 pos=radius*vec3(cos(theta),position.z,-sin(theta));
          vec4 p=modelViewMatrix*vec4(pos,1.);
          gl_Position=projectionMatrix*p;
          gl_PointSize=px*(.65+color.r*1.48);
          shade=color;
        }`,
        fragmentShader: `varying vec3 shade;void main(){gl_FragColor=vec4(shade,.74*(1.-smoothstep(.18,.55,length(gl_PointCoord-.5))));}`,
      }),
    )
    this.dust.frustumCulled = false
    const rock = new T.IcosahedronGeometry(1, 0)
    const material = new T.MeshStandardMaterial({ color: '#938780', roughness: 1, flatShading: true })
    this.rocks = new T.InstancedMesh(rock, material, 440)
    this.rocks.frustumCulled = false
    const dummy = new T.Object3D()
    for (let i = 0; i < 440; i++) {
      const size = (0.1 + rand() ** 4) * 0.00039
      dummy.position.set(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(0.06)
      dummy.scale.set(size * 1.36, size * 0.72, size)
      dummy.rotation.set(rand() * tau, rand() * tau, rand() * tau)
      dummy.updateMatrix()
      this.rocks.setMatrixAt(i, dummy.matrix)
    }
  }
  update(days: number, origin: T.Vector3, camera: T.Vector3, scale: number, atlas: number, enabled: boolean) {
    this.dust.visible = enabled
    this.dust.position.copy(origin).negate()
    const u = this.dust.material.uniforms
    u.days.value = days
    u.atlas.value = atlas
    u.scale.value = scale
    const r = camera.length()
    const near = this.outer ? r > 30 && r < 50 : r > 2.1 && r < 3.35
    const visible = enabled && atlas === 0 && near && Math.abs(camera.y) < r * 0.065
    if (visible) {
      if (!this.rocks.visible || this.center.distanceTo(camera) > 0.025) this.center.copy(camera)
      this.rocks.position.copy(this.center).sub(origin)
      this.rocks.rotation.y = days * 0.04 * deg
    }
    this.rocks.visible = visible
  }
}
