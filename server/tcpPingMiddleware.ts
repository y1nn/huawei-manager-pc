import net from 'node:net';
import type { ConnectMiddleware } from './proxyMiddleware.ts';
import { isPrivateOrLoopbackIPv4 } from './proxyMiddleware.ts';

export const ALLOWED_PING_HOSTS = new Set<string>([
  // Public DNS
  '1.1.1.1',
  '8.8.8.8',
  '9.9.9.9',
  // AWS EU & ME
  'dynamodb.eu-central-1.amazonaws.com',
  'dynamodb.eu-west-3.amazonaws.com',
  'dynamodb.eu-west-2.amazonaws.com',
  'dynamodb.eu-west-1.amazonaws.com',
  'dynamodb.eu-south-2.amazonaws.com',
  'dynamodb.eu-north-1.amazonaws.com',
  'dynamodb.me-south-1.amazonaws.com',
  // Azure EU
  'westeurope.blob.core.windows.net',
  'uksouth.blob.core.windows.net',
  'germanywestcentral.blob.core.windows.net',
  // GCP EU
  'europe-west4-compute.googleapis.com',
  'europe-west3-compute.googleapis.com',
  'europe-west9-compute.googleapis.com',
  // Cloudflare
  'speed.cloudflare.com',
]);

export type TcpPingErrorCode = 'TIMEOUT' | 'REFUSED' | 'DNS_ERROR' | 'ERROR';

export interface TcpPingResult {
  ok: boolean;
  host: string;
  port: number;
  latencyMs: number | null;
  error?: TcpPingErrorCode;
}

export function isAllowedPingHost(rawHost: string): boolean {
  const host = rawHost.trim().toLowerCase();
  if (!host || /[\s:/\\@?#]/.test(host)) return false;
  if (host === 'localhost') return true;
  if (isPrivateOrLoopbackIPv4(host)) return true;
  return ALLOWED_PING_HOSTS.has(host);
}

function classifyError(err: NodeJS.ErrnoException): TcpPingErrorCode {
  const code = err.code || '';
  if (code === 'ECONNREFUSED') return 'REFUSED';
  if (code === 'ETIMEDOUT') return 'TIMEOUT';
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN' || code === 'EAI_NONAME') return 'DNS_ERROR';
  return 'ERROR';
}

/**
 * Performs a pure TCP SYN-ACK handshake measurement using Node's `net` socket
 * and `process.hrtime.bigint()`. No artificial latency floor and no spike suppression.
 */
export function measureTcpPing(host: string, port: number, timeoutMs: number): Promise<TcpPingResult> {
  return new Promise((resolve) => {
    let settled = false;
    let startNs = process.hrtime.bigint();

    const socket = net.createConnection({ host, port });

    const finish = (result: TcpPingResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(guardTimer);
      socket.removeAllListeners();
      socket.destroy();
      resolve(result);
    };

    // Guard timer covers both DNS lookup stalls and TCP connect timeouts
    const guardTimer = setTimeout(() => {
      finish({ ok: false, host, port, latencyMs: null, error: 'TIMEOUT' });
    }, timeoutMs);

    // Reset timer after DNS lookup completes so latency measures pure TCP SYN-ACK RTT
    socket.on('lookup', (err) => {
      if (!err) {
        startNs = process.hrtime.bigint();
      }
    });

    socket.on('connect', () => {
      const elapsedNs = process.hrtime.bigint() - startNs;
      const latencyMs = Math.round((Number(elapsedNs) / 1_000_000) * 10) / 10;
      finish({ ok: true, host, port, latencyMs });
    });

    socket.on('timeout', () => {
      finish({ ok: false, host, port, latencyMs: null, error: 'TIMEOUT' });
    });

    socket.on('error', (err: NodeJS.ErrnoException) => {
      finish({ ok: false, host, port, latencyMs: null, error: classifyError(err) });
    });

    socket.setTimeout(timeoutMs);
  });
}

/**
 * Connect/Express middleware for `GET /api-ping?host=...&port=...&timeout=...`.
 */
export function createTcpPingMiddleware(): ConnectMiddleware {
  return (req, res, _next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');

    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return;
    }

    if (req.method !== 'GET') {
      res.statusCode = 405;
      res.end(JSON.stringify({ ok: false, error: 'METHOD_NOT_ALLOWED' }));
      return;
    }

    try {
      const rawUrl = req.url || '/';
      const parsedUrl = new URL(rawUrl, 'http://localhost');
      const host = (parsedUrl.searchParams.get('host') || '').trim().toLowerCase();

      if (!host || !isAllowedPingHost(host)) {
        res.statusCode = 400;
        res.end(JSON.stringify({ ok: false, error: 'HOST_NOT_ALLOWED' }));
        return;
      }

      const rawPort = parsedUrl.searchParams.get('port');
      let port = 443;
      if (rawPort !== null && rawPort.trim() !== '') {
        if (!/^\d{1,5}$/.test(rawPort.trim())) {
          res.statusCode = 400;
          res.end(JSON.stringify({ ok: false, error: 'INVALID_PORT' }));
          return;
        }
        port = Number(rawPort.trim());
        if (!Number.isInteger(port) || port < 1 || port > 65535) {
          res.statusCode = 400;
          res.end(JSON.stringify({ ok: false, error: 'INVALID_PORT' }));
          return;
        }
      }

      const rawTimeout = parsedUrl.searchParams.get('timeout');
      const parsedTimeout = rawTimeout ? Number(rawTimeout) : 3000;
      const timeoutMs = Number.isFinite(parsedTimeout)
        ? Math.min(5000, Math.max(500, Math.round(parsedTimeout)))
        : 3000;

      void measureTcpPing(host, port, timeoutMs).then((result) => {
        if (!res.writableEnded) {
          res.statusCode = 200;
          res.end(JSON.stringify(result));
        }
      });
    } catch {
      if (!res.writableEnded) {
        res.statusCode = 400;
        res.end(JSON.stringify({ ok: false, error: 'BAD_REQUEST' }));
      }
    }
  };
}
