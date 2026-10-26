import express from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';
import cors from 'cors';

const app = express();
const PORT = 3001;

// Default router IP
let routerHost = process.env.ROUTER_HOST || '192.168.8.1';

app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', '__RequestVerificationToken', 'Cookie'],
  exposedHeaders: ['Set-Cookie', '__RequestVerificationToken'],
}));

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', routerHost });
});

// Update router host
app.post('/config/host', express.json(), (req, res) => {
  const { host } = req.body;
  if (host) {
    routerHost = host;
    res.json({ status: 'ok', routerHost });
  } else {
    res.status(400).json({ error: 'host is required' });
  }
});

// Proxy all /api/* requests to the router
app.use('/api', (req, res, next) => {
  const proxy = createProxyMiddleware({
    target: `http://${routerHost}`,
    changeOrigin: true,
    selfHandleResponse: false,
    on: {
      proxyReq: (proxyReq, req) => {
        // Forward the verification token header
        const token = req.headers['__requestverificationtoken'];
        if (token) {
          proxyReq.setHeader('__RequestVerificationToken', token as string);
        }
        // Forward cookies
        const cookie = req.headers['cookie'];
        if (cookie) {
          proxyReq.setHeader('Cookie', cookie);
        }
      },
      proxyRes: (proxyRes, req, res) => {
        // Forward Set-Cookie headers
        const setCookie = proxyRes.headers['set-cookie'];
        if (setCookie) {
          res.setHeader('Set-Cookie', setCookie);
        }
        // Forward verification token
        const token = proxyRes.headers['__requestverificationtoken'];
        if (token) {
          res.setHeader('__RequestVerificationToken', token);
        }
      }
    }
  });
  proxy(req, res, next);
});

app.listen(PORT, () => {
  console.log(`🚀 Huawei Manager Proxy Server running on http://localhost:${PORT}`);
  console.log(`📡 Proxying to router at http://${routerHost}`);
  console.log(`\nChange router IP: POST http://localhost:${PORT}/config/host {"host":"192.168.x.x"}`);
});
