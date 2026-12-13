import { offlinePlugin } from './offline-plugin';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vite.dev/config/
export default defineConfig(({ isSsrBuild }) => ({
  plugins: [react(), offlinePlugin()],
  // The server loads the rendered public pages without installing the client's packages.
  ssr: { noExternal: true },
  build: { copyPublicDir: !isSsrBuild },
  server: {
    port: 5178,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://localhost:8088',
      },
    },
  },
}));
