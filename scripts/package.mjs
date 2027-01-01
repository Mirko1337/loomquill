import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { zipSync, strToU8, unzipSync } from 'fflate'
import assert from 'node:assert/strict'
const version = JSON.parse(readFileSync('package.json', 'utf8')).version
if (process.env.GITHUB_REF_TYPE === 'tag') assert.equal(process.env.GITHUB_REF_NAME, 'v' + version)
const file = 'LoomQuill-' + version + '-portable.zip'
const files = {
  'LoomQuill.html': readFileSync('dist/portable/index.html'),
  'Start here.txt': strToU8(
    'LoomQuill ' +
      version +
      '\r\n\r\nExtract this ZIP. Open LoomQuill.html in a regular browser window. No installer, server or internet connection is needed.\r\n\r\nLoomQuill is free and open source under the MIT License. See License.txt, Terms.txt and Third-party notices.txt.\r\n\r\nUse the same file location and browser profile each time. Download editable .loomquill projects from the Save menu before moving, updating or clearing browser data. Import project opens these files in either edition. PDFs are for printing.\r\n',
  ),
  'License.txt': readFileSync('LICENSE.md'),
  'Terms.txt': readFileSync('TERMS.md'),
  'Privacy.txt': readFileSync('PRIVACY.md'),
  'Third-party notices.txt': readFileSync('src/notices.txt'),
}
const bytes = zipSync(files, { level: 9, mtime: new Date(2020, 0, 1) })
const extracted = unzipSync(bytes)
assert.deepEqual(Object.keys(extracted), Object.keys(files))
for (const [name, data] of Object.entries(files)) assert.ok(Buffer.from(extracted[name]).equals(data))
mkdirSync('release', { recursive: true })
writeFileSync('release/' + file, bytes)
writeFileSync(
  'release/SHA256SUMS.txt',
  createHash('sha256').update(bytes).digest('hex') + '  ' + file + '\n',
)
