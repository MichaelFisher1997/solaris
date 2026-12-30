// The optional single-file build embeds the same images in a JSON manifest.
const manifest = document.getElementById('embedded-assets')
const urls: Record<string, string> = manifest ? JSON.parse(manifest.textContent!) : {}
export const asset = (path: string) => urls[path] ?? path
