import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
export default defineConfig(({ mode }) => {
  const outDir = mode === 'online' ? 'dist/online' : 'dist/portable'
  return {
    base: './',
    publicDir: false,
    build: { outDir, target: 'es2022', sourcemap: false },
    plugins: [
      viteSingleFile(),
      {
        name: 'page-policy',
        apply: 'build',
        enforce: 'post',
        closeBundle() {
          const path = outDir + '/index.html'
          const html = readFileSync(path, 'utf8').replace(/\r\n/g, '\n')
          const hash = (s: string) => "'sha256-" + createHash('sha256').update(s).digest('base64') + "'"
          const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) =>
            hash(m[1]),
          )
          if (!scripts.length) throw Error('Missing application script')
          const policy =
            "default-src 'none'; script-src " +
            scripts.join(' ') +
            "; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'"
          writeFileSync(
            path,
            html.replace(
              '<head>',
              '<head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="' +
                policy +
                '">',
            ),
          )
        },
      },
    ],
  }
})
