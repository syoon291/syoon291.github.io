// Developer check only. The committed files run directly on GitHub Pages.
const { createHash } = require('node:crypto')
const { readFileSync, writeFileSync } = require('node:fs')
const { resolve } = require('node:path')
const { runInNewContext } = require('node:vm')

const root = resolve(__dirname, '../../../side-trips')
const worker = resolve(root, 'sw.js')
const source = readFileSync(worker, 'utf8')
const manifest = runInNewContext(source + '\n;({ FILES, VERSION })', {
  URL, self: { registration: { scope: 'https://example.test/side-trips/' }, addEventListener() {} }
})
const files = Array.from(manifest.FILES)
const version = manifest.VERSION
function digest() {
  const hash = createHash('sha256').update(source.replace(version, 'VERSION'))
  for (const file of files) {
    const path = file === './' ? 'index.html' : file
    hash.update(path).update(readFileSync(resolve(root, path)))
  }
  return hash.digest('hex').slice(0, 16)
}
if (require.main === module && process.argv.includes('--write')) {
  const next = digest()
  if (next !== version) writeFileSync(worker, source.replace(version, next))
  console.log('Side Trips offline version', next)
}
module.exports = { root, source, files, version, digest }
