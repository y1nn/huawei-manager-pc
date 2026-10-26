import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import net from 'net'

function tcpPingPlugin() {
  return {
    name: 'tcp-ping-probe-plugin',
    configureServer(server: any) {
      server.middlewares.use('/api-ping', (req: any, res: any) => {
        try {
          const url = new URL(req.url, 'http://localhost:5173');
          const host = url.searchParams.get('host');
          const port = parseInt(url.searchParams.get('port') || '443', 10);
          if (!host) {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json');
            return res.end(JSON.stringify({ error: 'Missing host' }));
          }

          const start = performance.now();
          const socket = net.createConnection({ host, port, timeout: 2500 }, () => {
            const latency = Math.round(performance.now() - start);
            socket.destroy();
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ latency, host, port, ok: true }));
          });

          socket.on('error', (err: any) => {
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ latency: null, host, port, ok: false, error: err.message }));
          });

          socket.on('timeout', () => {
            socket.destroy();
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ latency: null, host, port, ok: false, timeout: true }));
          });
        } catch (e: any) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: e.message }));
        }
      });
    },
  };
}

function cleanCookie(rawCookie: string): string {
  if (!rawCookie) return '';
  return rawCookie
    .split(';')
    .map(p => p.trim())
    .filter(p => {
      const lower = p.toLowerCase();
      return p.length > 0 &&
        !lower.startsWith('path=') &&
        !lower.startsWith('domain=') &&
        !lower.startsWith('expires=') &&
        !lower.startsWith('max-age=') &&
        !lower.startsWith('samesite=') &&
        lower !== 'httponly' &&
        lower !== 'secure';
    })
    .join('; ');
}

export default defineConfig({
  plugins: [react(), tailwindcss(), tcpPingPlugin()],
  server: {
    port: 5173,
    open: false,
    proxy: {
      '/api': {
        target: 'http://192.168.8.1',
        changeOrigin: true,
        secure: false,
        timeout: 8000,
        router: (req: any) => {
          const customHost = req.headers['x-router-host'] as string;
          return customHost ? `http://${customHost}` : 'http://192.168.8.1';
        },
        configure: (proxy: any) => {
          // Session cookie memory store per router host
          const routerSessions = new Map<string, string>();

          proxy.on('proxyReq', (proxyReq: any, req: any) => {
            const host = (req.headers['x-router-host'] as string) || '192.168.8.1';

            // 1. Handle Cookie: check client header, fallback to memory store
            const clientCookie = (req.headers['x-router-cookie'] as string) || (req.headers['cookie'] as string);
            if (clientCookie) {
              const cleaned = cleanCookie(clientCookie);
              if (cleaned) {
                routerSessions.set(host, cleaned);
                proxyReq.setHeader('Cookie', cleaned);
              }
            } else if (routerSessions.has(host)) {
              proxyReq.setHeader('Cookie', routerSessions.get(host)!);
            }

            // 2. Handle CSRF verification tokens with strict header casing for Huawei firmware
            const incomingToken = (req.headers['__requestverificationtoken'] ||
              req.headers['__RequestVerificationToken'] ||
              req.headers['x-router-token']) as string;
            if (incomingToken) {
              proxyReq.setHeader('__RequestVerificationToken', incomingToken);
            }

            // 3. Rewrite CSRF Headers to match router host
            proxyReq.setHeader('Origin', `http://${host}`);
            proxyReq.setHeader('Referer', `http://${host}/html/index.html`);
            proxyReq.setHeader('Host', host);
            proxyReq.setHeader('X-Requested-With', 'XMLHttpRequest');
          });

          proxy.on('proxyRes', (proxyRes: any, req: any, res: any) => {
            const host = (req.headers['x-router-host'] as string) || '192.168.8.1';
            const url = req.url || '';

            // Handle explicit logout
            if (url.includes('/api/user/logout')) {
              routerSessions.delete(host);
            }

            // Intercept Set-Cookie from router, store it safely and pass to frontend
            const setCookie = proxyRes.headers['set-cookie'];
            if (setCookie && (proxyRes.statusCode ?? 200) < 400) {
              const rawCookieStr = Array.isArray(setCookie) ? setCookie.join('; ') : setCookie;
              const cookieStr = cleanCookie(rawCookieStr);
              const isLogin = url.includes('/api/user/login');
              const isValidCookie = cookieStr && !cookieStr.includes('deleted') && !cookieStr.includes('SessionID=""');

              if (isValidCookie) {
                // Update session on login or when store is empty (do not overwrite active session with anonymous SesTokInfo)
                if (isLogin || !routerSessions.has(host)) {
                  routerSessions.set(host, cookieStr);
                  res.setHeader('x-router-set-cookie', cookieStr);
                }
              }
            }

            // Intercept new Verification Token from router (supports various Huawei firmware variants)
            const newToken = proxyRes.headers['__requestverificationtoken'] ||
              proxyRes.headers['__RequestVerificationToken'] ||
              proxyRes.headers['__requestverificationtokenone'] ||
              proxyRes.headers['__requestverificationtokentwo'];
            if (newToken) {
              const tokenStr = Array.isArray(newToken) ? newToken[0] : (newToken as string);
              res.setHeader('x-router-new-token', tokenStr);
            }
          });

          // Prevent Vite dev server crash during router reboot or temporary network drop
          proxy.on('error', (err: any, _req: any, res: any) => {
            if (res && 'writeHead' in res && !res.headersSent) {
              res.writeHead(502, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ error: 'ROUTER_UNREACHABLE', message: err.message }));
            }
          });
        },
      } as any,
    },
  },
})
