import { readFile, writeFile } from 'node:fs/promises'
import { extname } from 'node:path'

const manifest: Record<string, string> = {}
const mime: Record<string, string> = {
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
}
for await (const file of new Bun.Glob('**/*.{webp,png,svg,woff2}').scan('dist')) {
  const data = await readFile(`dist/${file}`)
  manifest[`/${file}`] = `data:${mime[extname(file)]};base64,${data.toString('base64')}`
}
const html = await readFile('dist/index.html', 'utf8')
const js = html.match(/<script[^>]+src="([^"]+)"[^>]*><\/script>/)!
const sheet = html.match(/<link rel="stylesheet"[^>]+href="([^"]+)"[^>]*>/)!
const code = await readFile(`dist${js[1]}`, 'utf8')
const css = await readFile(`dist${sheet[1]}`, 'utf8')
const inline = html
  .replace('/solaris.svg', manifest['/solaris.svg'])
  .replace(
    sheet[0],
    () => `<style>${css.replace(/url\((\/[^)]+)\)/g, (_, path) => `url(${manifest[path]})`)}</style>`,
  )
  .replace(
    js[0],
    () => `<script type="application/json" id="embedded-assets">${JSON.stringify(manifest)}</script>
    <script type="module">${code.replace(/<\/script/gi, '<\\/script')}</script>`,
  )
await writeFile('dist/Solaris.html', inline)
console.log(`Offline simulator: dist/Solaris.html (${(inline.length / 1e6).toFixed(1)} MB)`)
