import http from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';

export type ConnectNext = (err?: unknown) => void;
export type ConnectMiddleware = (
  req: IncomingMessage & { originalUrl?: string },
  res: ServerResponse,
  next: ConnectNext,
) => void;

const DEFAULT_ROUTER_HOST = '192.168.8.1';
const UPSTREAM_TIMEOUT_MS = 5000;

// Shared non-keepalive agent: zero per-request allocation, avoids stale socket ECONNRESET on Huawei HiLink httpd
const routerHttpAgent = new http.Agent({
  keepAlive: false,
  maxSockets: 16,
});

const EXPOSED_HEADERS = [
  'x-router-set-cookie',
  'x-router-token',
  'x-router-token-1',
  'x-router-token-2',
].join(', ');

/**
 * Strictly validates an IPv4 address string as RFC1918 private or 127.0.0.1.
 * Rejects leading zeros, out-of-range octets, and non-numeric input.
 */
export function isPrivateOrLoopbackIPv4(ip: string): boolean {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip);
  if (!match) return false;

  const octets = [match[1], match[2], match[3], match[4]].map((part) => {
    const num = Number(part);
    return String(num) === part && num >= 0 && num <= 255 ? num : -1;
  });

  if (octets.some((n) => n < 0)) return false;

  const [a, b, c, d] = octets;
  if (a === 192 && b === 168) return true;
  if (a === 10) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 127 && b === 0 && c === 0 && d === 1) return true;
  return false;
}

/**
 * Validates and parses a router host header (`host` or `host:port`).
 * Allows ONLY RFC1918 private IPv4s, 127.0.0.1, or localhost (anti-SSRF).
 */
export function parseValidRouterHost(raw: string): { hostname: string; port: number; hostHeader: string } | null {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || /[\s/\\@?#]/.test(trimmed)) {
    return null;
  }

  const match = /^([^:]+)(?::([1-9]\d{0,4}))?$/.exec(trimmed);
  if (!match) return null;

  const hostname = match[1];
  const portStr = match[2];

  if (hostname !== 'localhost' && !isPrivateOrLoopbackIPv4(hostname)) {
    return null;
  }

  let port = 80;
  if (portStr !== undefined) {
    port = Number(portStr);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      return null;
    }
  }

  const hostHeader = portStr !== undefined ? `${hostname}:${port}` : hostname;
  return { hostname, port, hostHeader };
}

export function isValidRouterHost(raw: string): boolean {
  return parseValidRouterHost(raw) !== null;
}

function getHeaderString(value: string | string[] | undefined): string {
  if (!value) return '';
  return Array.isArray(value) ? value[0] || '' : value;
}

/**
 * Extracts a clean `SessionID=<value>` pair from upstream Set-Cookie headers.
 * Ignores deleted or empty SessionID values.
 */
export function extractSessionCookie(setCookie: string | string[] | undefined): string | null {
  if (!setCookie) return null;
  const entries = Array.isArray(setCookie) ? setCookie : [setCookie];
  let latest: string | null = null;

  for (const entry of entries) {
    const match = /(?:^|[;,\s])SessionID=([^;,\r\n]*)/i.exec(entry);
    if (match) {
      const value = match[1].trim();
      if (value && value !== '""' && value.toLowerCase() !== 'deleted') {
        latest = `SessionID=${value}`;
      }
    }
  }

  return latest;
}

/**
 * Sanitizes client-supplied x-router-cookie to strip cookie attributes and control characters.
 */
function sanitizeOutboundCookie(raw: string): string {
  return raw
    .replace(/[\r\n]/g, '')
    .split(';')
    .map((part) => part.trim())
    .filter((part) => {
      if (!part || !part.includes('=')) return false;
      const lower = part.toLowerCase();
      return (
        !lower.startsWith('path=') &&
        !lower.startsWith('domain=') &&
        !lower.startsWith('expires=') &&
        !lower.startsWith('max-age=') &&
        !lower.startsWith('samesite=') &&
        lower !== 'httponly' &&
        lower !== 'secure'
      );
    })
    .join('; ');
}

function sendJson(res: ServerResponse, statusCode: number, payload: Record<string, unknown>): void {
  if (res.headersSent || res.writableEnded) return;
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

/**
 * Unified zero-leak HTTP proxy middleware for Huawei HiLink `/api/*` endpoints.
 * Usable in both Express (`server.ts`) and Vite (`vite.config.ts`).
 */
export function createRouterProxyMiddleware(): ConnectMiddleware {
  return (req, res, _next) => {
    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.setHeader('Access-Control-Expose-Headers', EXPOSED_HEADERS);
      res.end();
      return;
    }

    const rawHostHeader = getHeaderString(req.headers['x-router-host']) || DEFAULT_ROUTER_HOST;
    const parsedHost = parseValidRouterHost(rawHostHeader);

    if (!parsedHost) {
      sendJson(res, 400, { error: 'INVALID_ROUTER_HOST' });
      return;
    }

    const rawUrl = req.originalUrl || req.url || '/';
    const upstreamPath = rawUrl.startsWith('/api')
      ? rawUrl
      : `/api${rawUrl.startsWith('/') ? rawUrl : `/${rawUrl}`}`;

    const method = (req.method || 'GET').toUpperCase();
    const upstreamHeaders: http.OutgoingHttpHeaders = {
      Host: parsedHost.hostHeader,
      Origin: `http://${parsedHost.hostHeader}`,
      Referer: `http://${parsedHost.hostHeader}/html/home.html`,
      'X-Requested-With': 'XMLHttpRequest',
      Accept: '*/*',
    };

    // Cookie: strictly ONLY from x-router-cookie (never browser Cookie header, no shared global store)
    const rawRouterCookie = getHeaderString(req.headers['x-router-cookie']);
    if (rawRouterCookie) {
      const cleaned = sanitizeOutboundCookie(rawRouterCookie);
      if (cleaned) {
        upstreamHeaders['Cookie'] = cleaned;
      }
    }

    // Forward CSRF verification token if present
    const incomingToken = getHeaderString(req.headers['__requestverificationtoken']).replace(/[\r\n]/g, '').trim();
    if (incomingToken) {
      upstreamHeaders['__RequestVerificationToken'] = incomingToken;
    }

    // Forward Content-Type (default XML on POST/PUT/PATCH)
    const incomingContentType = getHeaderString(req.headers['content-type']);
    if (incomingContentType) {
      upstreamHeaders['Content-Type'] = incomingContentType;
    } else if (method === 'POST' || method === 'PUT' || method === 'PATCH') {
      upstreamHeaders['Content-Type'] = 'application/xml; charset=UTF-8';
    }

    const incomingContentLength = getHeaderString(req.headers['content-length']);
    if (incomingContentLength) {
      upstreamHeaders['Content-Length'] = incomingContentLength;
    }

    let settled = false;
    let timedOut = false;

    const proxyReq = http.request(
      {
        hostname: parsedHost.hostname,
        port: parsedHost.port,
        path: upstreamPath,
        method,
        headers: upstreamHeaders,
        agent: routerHttpAgent,
      },
      (proxyRes) => {
        if (settled) {
          proxyRes.resume();
          return;
        }
        settled = true;

        const statusCode = proxyRes.statusCode ?? 502;
        res.statusCode = statusCode;

        // Copy safe upstream headers, explicitly STRIPPING set-cookie so the browser never stores router cookies
        const contentType = proxyRes.headers['content-type'];
        if (contentType) {
          res.setHeader('Content-Type', contentType);
        }
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Access-Control-Expose-Headers', EXPOSED_HEADERS);

        // Extract SessionID from upstream Set-Cookie into custom header
        const sessionCookie = extractSessionCookie(proxyRes.headers['set-cookie']);
        if (sessionCookie) {
          res.setHeader('x-router-set-cookie', sessionCookie);
        }

        // Extract HiLink CSRF tokens (case-insensitive via Node's lowercased headers)
        const token = getHeaderString(proxyRes.headers['__requestverificationtoken']).trim();
        const tokenOne = getHeaderString(proxyRes.headers['__requestverificationtokenone']).trim();
        const tokenTwo = getHeaderString(proxyRes.headers['__requestverificationtokentwo']).trim();

        if (token) res.setHeader('x-router-token', token);
        if (tokenOne) res.setHeader('x-router-token-1', tokenOne);
        if (tokenTwo) res.setHeader('x-router-token-2', tokenTwo);

        proxyRes.on('error', (err) => {
          if (!res.headersSent) {
            sendJson(res, 502, { error: 'ROUTER_UNREACHABLE', message: err.message });
          } else if (!res.writableEnded) {
            res.end();
          }
        });

        proxyRes.pipe(res);
      },
    );

    proxyReq.setTimeout(UPSTREAM_TIMEOUT_MS, () => {
      if (settled) return;
      settled = true;
      timedOut = true;
      proxyReq.destroy();
      sendJson(res, 504, { error: 'ROUTER_TIMEOUT', message: 'Router request timed out' });
    });

    proxyReq.on('error', (err: NodeJS.ErrnoException) => {
      if (settled) return;
      settled = true;
      if (timedOut || err.code === 'ETIMEDOUT') {
        sendJson(res, 504, { error: 'ROUTER_TIMEOUT', message: 'Router request timed out' });
        return;
      }
      sendJson(res, 502, { error: 'ROUTER_UNREACHABLE', message: err.message || 'Router unreachable' });
    });

    // Abort upstream request if client disconnects prematurely
    res.on('close', () => {
      if (!settled && !res.writableEnded) {
        settled = true;
        proxyReq.destroy();
      }
    });

    if (method === 'GET' || method === 'HEAD' || method === 'DELETE') {
      proxyReq.end();
    } else {
      req.on('error', () => {
        if (!settled) {
          settled = true;
          proxyReq.destroy();
        }
      });
      req.pipe(proxyReq);
    }
  };
}
