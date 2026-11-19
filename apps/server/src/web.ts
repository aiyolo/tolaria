import { readFile, realpath, stat } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { extname, resolve, sep } from 'node:path'

/** A built web client served as static files. */
export interface WebAssets {
  /** Absolute path of the directory being served. */
  readonly dir: string
  /**
   * Answers one request when it is a static file of the web client.
   * Returns `false` for `/v1` and `/healthz`, which belong to the API.
   */
  handle(request: IncomingMessage, response: ServerResponse): Promise<boolean>
}

export interface WebAssetsOptions {
  /** Build directory to serve. */
  dir: string
  /** Token written into `index.html`; never written into any other file. */
  token: string
  log?: (message: string) => void
}

/** Configuration of static web hosting on `ServerOptions`. */
export interface WebOptions {
  /** Build directory to serve. */
  dir: string
  /** Token written into `index.html`; defaults to the server token. */
  token?: string
}

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8',
}

const API_PREFIX = '/v1'
const HEALTH_PATH = '/healthz'

/** MIME type of a static file; an unknown extension is served as bytes. */
export function contentTypeFor(path: string): string {
  return MIME_TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream'
}

/**
 * Places the runtime configuration at the start of the document's head.
 * The token goes through `JSON.stringify`, and `<`, `>` and `&` are escaped as well,
 * so even a token containing `</script>` cannot close the surrounding element.
 */
export function injectRuntimeConfig(html: string, token: string): string {
  const tokenLiteral = JSON.stringify(token)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
  const script = `<script>window.TOLARIA_REMOTE_URL = window.location.origin; window.TOLARIA_REMOTE_TOKEN = ${tokenLiteral};</script>`
  const head = /<head\b[^>]*>/i.exec(html)
  if (head) {
    const at = head.index + head[0].length
    return html.slice(0, at) + script + html.slice(at)
  }
  const close = /<\/head>/i.exec(html)
  if (close) return html.slice(0, close.index) + script + html.slice(close.index)
  return script + html
}

/** Whether the path belongs to the API, which must never be answered with static files. */
function isApiPath(pathname: string): boolean {
  return (
    pathname === HEALTH_PATH ||
    pathname.startsWith(`${HEALTH_PATH}/`) ||
    pathname === API_PREFIX ||
    pathname.startsWith(`${API_PREFIX}/`)
  )
}

/**
 * Resolves a request path inside `root`, or `null` when it would leave the directory.
 * Percent-encoding is decoded first, and the decoded path is resolved against the root,
 * so `..`, encoded slashes and Windows separators cannot escape it.
 */
function resolveTarget(root: string, pathname: string): string | null {
  let decoded: string
  try {
    decoded = decodeURIComponent(pathname)
  } catch {
    return null
  }
  if (decoded.includes('\0') || decoded.includes('\\')) return null
  const candidate = resolve(root, decoded.replace(/^\/+/, ''))
  if (candidate !== root && !candidate.startsWith(root + sep)) return null
  return candidate
}

/** A regular file inside the root, after following symlinks; `null` otherwise. */
async function realFile(rootReal: string, candidate: string): Promise<string | null> {
  const info = await stat(candidate).catch(() => null)
  if (!info?.isFile()) return null
  const real = await realpath(candidate).catch(() => null)
  if (!real) return null
  if (real !== rootReal && !real.startsWith(rootReal + sep)) return null
  return real
}

/** The file a request names, following a directory to its `index.html`. */
async function findFile(rootReal: string, candidate: string): Promise<string | null> {
  const direct = await realFile(rootReal, candidate)
  if (direct) return direct
  const info = await stat(candidate).catch(() => null)
  if (info?.isDirectory()) return realFile(rootReal, resolve(candidate, 'index.html'))
  return null
}

function sendText(response: ServerResponse, status: number, message: string, headOnly: boolean): void {
  const bytes = Buffer.from(message)
  response.writeHead(status, {
    'content-type': 'text/plain; charset=utf-8',
    'content-length': String(bytes.byteLength),
    'x-content-type-options': 'nosniff',
  })
  response.end(headOnly ? undefined : bytes)
}

function wantsDocument(request: IncomingMessage): boolean {
  return (request.headers.accept ?? '').toLowerCase().includes('text/html')
}

/** Whether the last path segment looks like a file rather than an app route. */
function hasExtension(pathname: string): boolean {
  return extname(pathname) !== ''
}

/**
 * Opens a built web client. Returns `null` when the directory or its `index.html`
 * is missing, which leaves static hosting disabled.
 */
export async function openWebAssets(options: WebAssetsOptions): Promise<WebAssets | null> {
  const root = resolve(options.dir)
  const info = await stat(root).catch(() => null)
  if (!info?.isDirectory()) {
    options.log?.(`web client not hosted: ${root} is not a directory`)
    return null
  }
  const rootReal = await realpath(root).catch(() => null)
  if (!rootReal) {
    options.log?.(`web client not hosted: ${root} cannot be resolved`)
    return null
  }
  const indexReal = await realFile(rootReal, resolve(rootReal, 'index.html'))
  if (!indexReal) {
    options.log?.(`web client not hosted: ${root} has no index.html`)
    return null
  }
  const serve = async (request: IncomingMessage, response: ServerResponse): Promise<boolean> => {
    const pathname = new URL(request.url ?? '/', 'http://vault.invalid').pathname
    if (isApiPath(pathname)) return false
    const method = request.method ?? 'GET'
    const headOnly = method === 'HEAD'
    if (method !== 'GET' && !headOnly) {
      response.setHeader('allow', 'GET, HEAD')
      sendText(response, 405, 'method not allowed\n', false)
      return true
    }
    const candidate = resolveTarget(rootReal, pathname)
    if (!candidate) {
      sendText(response, 403, 'forbidden\n', headOnly)
      return true
    }
    let file = await findFile(rootReal, candidate)
    if (!file) {
      // A missing file with an extension is not an app route: do not answer it with the SPA shell.
      if (hasExtension(pathname) && !wantsDocument(request)) {
        sendText(response, 404, 'not found\n', headOnly)
        return true
      }
      file = indexReal
    }
    const raw = await readFile(file).catch(() => null)
    if (!raw) {
      sendText(response, 404, 'not found\n', headOnly)
      return true
    }
    const isIndex = file === indexReal
    const bytes = isIndex ? Buffer.from(injectRuntimeConfig(raw.toString('utf8'), options.token), 'utf8') : raw
    response.writeHead(200, {
      'content-type': contentTypeFor(file),
      'cache-control': isIndex ? 'no-store' : 'public, max-age=3600',
      'content-length': String(bytes.byteLength),
      'x-content-type-options': 'nosniff',
    })
    response.end(headOnly ? undefined : bytes)
    return true
  }
  return { dir: rootReal, handle: serve }
}
