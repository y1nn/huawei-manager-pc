import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';
import { createRouterProxyMiddleware } from './server/proxyMiddleware.ts';
import { createTcpPingMiddleware } from './server/tcpPingMiddleware.ts';

function huaweiDevBackendPlugin(): Plugin {
  const routerProxy = createRouterProxyMiddleware();
  const tcpPing = createTcpPingMiddleware();

  return {
    name: 'huawei-dev-backend',
    configureServer(server) {
      server.middlewares.use('/api-ping', tcpPing);
      server.middlewares.use('/api', routerProxy);
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), huaweiDevBackendPlugin()],
  server: {
    host: true,
    port: 5173,
    open: false,
  },
});
