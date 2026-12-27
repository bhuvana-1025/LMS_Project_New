import express from 'express'
import api from './node.js'
const app = express()
app.all('/api', api)
if (process.argv.includes('--prod')) {
  app.use(express.static('dist/client'))
  app.get(['/student', '/tutor', '/admin'], (_, res) =>
    res.sendFile('index.html', { root: 'dist/client' }),
  )
} else
  app.use(
    (
      await (
        await import('vite')
      ).createServer({
        server: {
          middlewareMode: true,
          allowedHosts: ['terminal.local'],
          fs: { deny: ['**/.local/**', '**/.env*', '**/.git/**', '**/server/**', '**/api/**'] },
        },
      })
    ).middlewares,
  )
const port = Number(process.env.PORT || process.argv[process.argv.indexOf('--port') + 1]) || 5173
app.listen(port, process.env.SITES_MANAGED_LINUX_CONTAINER === '1' ? '0.0.0.0' : '127.0.0.1', () =>
  console.log('Edu Connect listening on ' + port),
)
