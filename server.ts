import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRouterProxyMiddleware } from './server/proxyMiddleware.ts';
import { createTcpPingMiddleware } from './server/tcpPingMiddleware.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3001;
const HOST = '0.0.0.0';
const distDir = path.resolve(__dirname, 'dist');
const indexHtmlPath = path.join(distDir, 'index.html');

app.use(
  cors({
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'x-router-host',
      'x-router-cookie',
      '__RequestVerificationToken',
    ],
    exposedHeaders: [
      'x-router-set-cookie',
      'x-router-token',
      'x-router-token-1',
      'x-router-token-2',
    ],
  }),
);

// Health check endpoint (used by Start-HuaweiManager.bat readiness polling)
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', version: '2.0.0' });
});

// Unified Huawei HiLink router proxy (zero-leak, stateless, anti-SSRF)
app.use('/api', createRouterProxyMiddleware());

// Real TCP SYN-ACK ping probe endpoint
app.use('/api-ping', createTcpPingMiddleware());

// Serve built production frontend from dist/
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
}

// SPA fallback (Express 5 safe — avoids path-to-regexp '*' breaking change)
app.use((req, res, next) => {
  if (req.method !== 'GET' || req.path.startsWith('/api')) {
    next();
    return;
  }

  if (fs.existsSync(indexHtmlPath)) {
    res.sendFile(indexHtmlPath);
    return;
  }

  res.status(503).json({
    error: 'DIST_NOT_BUILT',
    message: 'Production bundle not found. Run `npm run build` first.',
  });
});

app.listen(PORT, HOST, () => {
  console.log(`Huawei Manager Pro v2 server listening on http://127.0.0.1:${PORT} (bound to ${HOST})`);
});
