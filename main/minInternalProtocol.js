const { pathToFileURL } = require('url')

const defaultCSP = "script-src 'self'; style-src 'self'; object-src 'none'; form-action 'self';"

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'min',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true // Min+: lets the start page stream its background video instead of loading it all into memory
    }
  }
])

/* Min+: min://media/<file> streams the start page background from the user data folder (only for the browser UI) */
function serveStartPageMedia (req, pathname) {
  const name = path.basename(decodeURIComponent(pathname))
  if (!/^plusNtpMedia\.[a-z0-9]+$/i.test(name)) {
    return new Response('bad', { status: 400 })
  }
  const file = path.join(app.getPath('userData'), name)
  let size
  try {
    size = fs.statSync(file).size
  } catch (e) {
    return new Response('not found', { status: 404 })
  }
  const types = { mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', mkv: 'video/x-matroska', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif' }
  const type = types[name.split('.').pop().toLowerCase()] || 'application/octet-stream'
  const range = /bytes=(\d*)-(\d*)/.exec(req.headers.get('range') || '')
  let start = 0
  let end = size - 1
  if (range) {
    if (range[1]) start = parseInt(range[1])
    if (range[2]) end = Math.min(size - 1, parseInt(range[2]))
    if (!range[1] && range[2]) { start = size - parseInt(range[2]); end = size - 1 }
  }
  const stream = require('stream').Readable.toWeb(fs.createReadStream(file, { start, end }))
  return new Response(stream, {
    status: range ? 206 : 200,
    headers: {
      'content-type': type,
      'content-length': String(end - start + 1),
      'accept-ranges': 'bytes',
      ...(range ? { 'content-range': 'bytes ' + start + '-' + end + '/' + size } : {}),
      'cache-control': 'no-cache'
    }
  })
}

function registerBundleProtocol (ses) {
  ses.protocol.handle('min', async (req) => {
    let { host, pathname } = new URL(req.url)

    if (pathname.charAt(0) === '/') {
      pathname = pathname.substring(1)
    }

    if (host === 'media' && ses === session.defaultSession) {
      return serveStartPageMedia(req, pathname)
    }

    if (host !== 'app') {
      return new Response('bad', {
        status: 400,
        headers: { 'content-type': 'text/html' }
      })
    }

    // NB, this checks for paths that escape the bundle, e.g.
    // app://bundle/../../secret_file.txt
    const pathToServe = path.resolve(__dirname, pathname)
    const relativePath = path.relative(__dirname, pathToServe)
    const isSafe = relativePath && !relativePath.startsWith('..') && !path.isAbsolute(relativePath)

    if (!isSafe) {
      return new Response('bad', {
        status: 400,
        headers: { 'content-type': 'text/html' }
      })
    }

    const response = await net.fetch(pathToFileURL(pathToServe).toString())

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: {
        'content-type': response.headers.get('content-type'),
        // Min+: the browser UI builds start-page styles at runtime, so it may use inline styles (scripts stay 'self')
        'content-security-policy': pathname === 'index.html' ? defaultCSP.replace("style-src 'self'", "style-src 'self' 'unsafe-inline'") : defaultCSP
      }
    })
  })
}

app.on('session-created', (ses) => {
  if (ses !== session.defaultSession) {
    registerBundleProtocol(ses)
  }
})
