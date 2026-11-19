import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ChangeEmitter } from '../src/changeEmitter.ts'
import { closeVaultServer, createVaultServer } from '../src/server.ts'
import { LocalDiskStore } from '../src/store.ts'
import type { Vault } from '../src/vault.ts'
import { contentTypeFor, injectRuntimeConfig, openWebAssets, type WebAssets } from '../src/web.ts'
import { createFixture, type Fixture } from './helpers.ts'

const TOKEN = 'web-hosting-test-token-0123456789'

const INDEX_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>Tolaria</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/app.js"></script>
  </body>
</html>
`

const APP_JS = 'console.log("app")\n'

const STATIC_FILES: Record<string, string> = {
  'index.html': INDEX_HTML,
  'app.js': APP_JS,
  'style.css': 'body { margin: 0 }\n',
  'data.json': '{"ok":true}\n',
  'icon.svg': '<svg xmlns="http://www.w3.org/2000/svg"></svg>\n',
  'pixel.png': 'not-a-real-png',
  'photo.jpg': 'not-a-real-jpg',
  'font.woff2': 'not-a-real-font',
  'favicon.ico': 'not-a-real-icon',
  'module.wasm': 'not-a-real-wasm',
  'assets/nested.js': 'console.log("nested")\n',
}

async function writeBuildDir(root: string): Promise<void> {
  await mkdir(join(root, 'assets'), { recursive: true })
  for (const [path, content] of Object.entries(STATIC_FILES)) {
    await writeFile(join(root, path), content)
  }
}

async function listen(server: Server): Promise<string> {
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => resolve())
  })
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`
}

async function stop(server: Server): Promise<void> {
  server.closeAllConnections()
  await new Promise<void>((resolve) => server.close(() => resolve()))
}

/** A server that answers with a marker when the web handler passes the request on. */
function staticServer(assets: WebAssets): Server {
  return createServer((request, response) => {
    void assets.handle(request, response).then(
      (handled) => {
        if (handled) return
        response.writeHead(418, { 'content-type': 'application/json' })
        response.end('{"fallthrough":true}')
      },
      (error: unknown) => {
        response.writeHead(500, { 'content-type': 'text/plain' })
        response.end(String(error))
      },
    )
  })
}

describe('web hosting', () => {
  let parent: string
  let root: string
  let assets: WebAssets
  let server: Server
  let base: string

  beforeEach(async () => {
    parent = await mkdtemp(join(tmpdir(), 'tolaria-web-test-'))
    root = join(parent, 'dist')
    await mkdir(root, { recursive: true })
    await writeFile(join(parent, 'secret.txt'), 'top secret')
    await writeBuildDir(root)
    assets = (await openWebAssets({ dir: root, token: TOKEN })) as WebAssets
    server = staticServer(assets)
    base = await listen(server)
  })

  afterEach(async () => {
    await stop(server)
    await rm(parent, { recursive: true, force: true })
  })

  it('serves index.html with the runtime configuration in the head', async () => {
    const response = await fetch(`${base}/`)
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('text/html; charset=utf-8')
    expect(response.headers.get('cache-control')).toBe('no-store')
    const html = await response.text()
    expect(html).toContain('window.TOLARIA_REMOTE_URL = window.location.origin;')
    expect(html).toContain(`window.TOLARIA_REMOTE_TOKEN = ${JSON.stringify(TOKEN)};`)
    expect(html.indexOf('window.TOLARIA_REMOTE_TOKEN')).toBeLessThan(html.indexOf('<title>'))
    expect(html.indexOf('window.TOLARIA_REMOTE_TOKEN')).toBeLessThan(html.indexOf('</head>'))
  })

  it('does not put the token into any other static file', async () => {
    for (const path of ['/app.js', '/style.css', '/data.json', '/assets/nested.js', '/icon.svg']) {
      const response = await fetch(`${base}${path}`)
      expect(response.status).toBe(200)
      expect(await response.text()).not.toContain(TOKEN)
    }
  })

  it.each([
    ['/app.js', 'text/javascript; charset=utf-8'],
    ['/style.css', 'text/css; charset=utf-8'],
    ['/data.json', 'application/json; charset=utf-8'],
    ['/icon.svg', 'image/svg+xml'],
    ['/pixel.png', 'image/png'],
    ['/photo.jpg', 'image/jpeg'],
    ['/font.woff2', 'font/woff2'],
    ['/favicon.ico', 'image/x-icon'],
    ['/module.wasm', 'application/wasm'],
  ])('serves %s as %s', async (path, type) => {
    const response = await fetch(`${base}${path}`)
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe(type)
  })

  it('knows the MIME type of each supported extension', () => {
    expect(contentTypeFor('index.html')).toBe('text/html; charset=utf-8')
    expect(contentTypeFor('main.js')).toBe('text/javascript; charset=utf-8')
    expect(contentTypeFor('main.css')).toBe('text/css; charset=utf-8')
    expect(contentTypeFor('data.json')).toBe('application/json; charset=utf-8')
    expect(contentTypeFor('logo.svg')).toBe('image/svg+xml')
    expect(contentTypeFor('logo.png')).toBe('image/png')
    expect(contentTypeFor('photo.jpg')).toBe('image/jpeg')
    expect(contentTypeFor('font.woff2')).toBe('font/woff2')
    expect(contentTypeFor('favicon.ico')).toBe('image/x-icon')
    expect(contentTypeFor('module.wasm')).toBe('application/wasm')
    expect(contentTypeFor('unknown.bin')).toBe('application/octet-stream')
  })

  it('answers HEAD with the headers of the file and no body', async () => {
    const response = await fetch(`${base}/app.js`, { method: 'HEAD' })
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('text/javascript; charset=utf-8')
    expect(response.headers.get('content-length')).toBe(String(Buffer.byteLength(APP_JS)))
    expect(await response.text()).toBe('')
  })

  it('refuses methods other than GET and HEAD', async () => {
    const response = await fetch(`${base}/app.js`, { method: 'POST', body: 'x' })
    expect(response.status).toBe(405)
    expect(response.headers.get('allow')).toBe('GET, HEAD')
  })

  it.each(['/%2e%2e%2fsecret.txt', '/%5c..%5csecret.txt', '/assets/%2e%2e%2f%2e%2e%2fsecret.txt'])(
    'refuses the escaping path %s',
    async (path) => {
      const response = await fetch(`${base}${path}`)
      expect(response.status).toBe(403)
      expect(await response.text()).not.toContain('top secret')
    },
  )

  it('falls back to index.html for an app route', async () => {
    const response = await fetch(`${base}/notes/123`)
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('text/html; charset=utf-8')
    expect(await response.text()).toContain(`window.TOLARIA_REMOTE_TOKEN = ${JSON.stringify(TOKEN)}`)
  })

  it('does not answer a missing asset with the app shell', async () => {
    const response = await fetch(`${base}/assets/missing.js`)
    expect(response.status).toBe(404)
    expect(await response.text()).not.toContain('window.TOLARIA_REMOTE_TOKEN')
  })

  it.each(['/v1/files', '/v1/does-not-exist', '/healthz'])('leaves %s to the API', async (path) => {
    const response = await fetch(`${base}${path}`)
    expect(response.status).toBe(418)
    expect(await response.text()).toBe('{"fallthrough":true}')
  })

  it('is disabled when the directory does not exist', async () => {
    const log: string[] = []
    const missing = await openWebAssets({ dir: join(parent, 'missing'), token: TOKEN, log: (message) => log.push(message) })
    expect(missing).toBeNull()
    expect(log.join('\n')).toMatch(/not hosted/)
  })

  it('is disabled when index.html is missing', async () => {
    const empty = join(parent, 'empty')
    await mkdir(empty, { recursive: true })
    expect(await openWebAssets({ dir: empty, token: TOKEN })).toBeNull()
  })
})

describe('injectRuntimeConfig', () => {
  it('escapes a token so it cannot close the surrounding script', () => {
    const html = injectRuntimeConfig('<html><head></head><body></body></html>', '</script><script>alert(1)</script>')
    expect(html).not.toContain('</script><script>alert(1)')
    expect(html).toContain('\\u003c/script\\u003e')
    expect(html.indexOf('<script>window.TOLARIA_REMOTE_URL')).toBeLessThan(html.indexOf('</head>'))
  })

  it('works with or without a head element', () => {
    const withHead = injectRuntimeConfig('<html><head><title>x</title></head></html>', 't')
    expect(withHead.indexOf('<script>window.TOLARIA_REMOTE_URL')).toBeLessThan(withHead.indexOf('<title>'))
    expect(injectRuntimeConfig('<div>x</div>', 't').startsWith('<script>')).toBe(true)
  })
})

describe('createVaultServer static web hosting', () => {
  let fixture: Fixture
  let vault: Vault
  let parent: string
  let webRoot: string
  let server: Server
  let base: string

  async function start(web: Parameters<typeof createVaultServer>[0]['web']): Promise<Server> {
    return createVaultServer({
      vault,
      store: new LocalDiskStore(join(fixture.root, 'server', 'state')),
      token: TOKEN,
      maxBodyBytes: 1024 * 1024,
      collab: false,
      changes: new ChangeEmitter(),
      web,
    })
  }

  beforeEach(async () => {
    fixture = await createFixture()
    vault = await fixture.openVault({ fetchIntervalMs: 0 })
    parent = await mkdtemp(join(tmpdir(), 'tolaria-web-server-test-'))
    webRoot = join(parent, 'dist')
    await mkdir(webRoot, { recursive: true })
    await writeBuildDir(webRoot)
    server = await start({ dir: webRoot })
    base = await listen(server)
  })

  afterEach(async () => {
    await closeVaultServer(server)
    await vault.idle()
    await fixture.cleanup()
    await rm(parent, { recursive: true, force: true })
  })

  it('serves the web client without touching the API', async () => {
    const page = await fetch(`${base}/`)
    expect(page.status).toBe(200)
    expect(await page.text()).toContain(`window.TOLARIA_REMOTE_TOKEN = ${JSON.stringify(TOKEN)}`)

    const api = await fetch(`${base}/v1/vault`, { headers: { authorization: `Bearer ${TOKEN}` } })
    expect(api.status).toBe(200)
    expect(api.headers.get('content-type')).toContain('application/json')
    const body = (await api.json()) as { protocolVersion?: string }
    expect(typeof body.protocolVersion).toBe('string')

    const missing = await fetch(`${base}/v1/does-not-exist`, { headers: { authorization: `Bearer ${TOKEN}` } })
    expect(missing.status).toBe(404)
    expect(missing.headers.get('content-type')).toContain('application/json')
    expect(await missing.text()).not.toContain('window.TOLARIA_REMOTE_TOKEN')
  })

  it('accepts prepared web assets', async () => {
    const prepared = await openWebAssets({ dir: webRoot, token: TOKEN })
    if (!prepared) throw new Error('expected web assets')
    await closeVaultServer(server)
    server = await start(prepared)
    base = await listen(server)
    const page = await fetch(`${base}/`)
    expect(page.status).toBe(200)
    expect(await page.text()).toContain(`window.TOLARIA_REMOTE_TOKEN = ${JSON.stringify(TOKEN)}`)
  })
})
