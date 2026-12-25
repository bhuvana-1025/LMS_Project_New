import { build } from 'esbuild'
import fs from 'node:fs'
if (fs.existsSync('.openai/hosting.json')) {
  await build({
    entryPoints: ['server/worker.js'],
    format: 'esm',
    platform: 'browser',
    bundle: true,
    minify: true,
    loader: { '.html': 'text' },
    outfile: 'dist/server/index.js',
  })
  fs.mkdirSync('dist/.openai', { recursive: true })
  fs.copyFileSync('.openai/hosting.json', 'dist/.openai/hosting.json')
}
