import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Dev server binds to loopback only. The browser calls the API on the same origin
// (/api and /socket.io); Vite proxies those paths to the local API.
const apiProxy = {
  '/api': { target: 'http://127.0.0.1:3001', changeOrigin: false },
  '/socket.io': { target: 'http://127.0.0.1:3001', ws: true, changeOrigin: false },
};

export default defineConfig({
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 3000,
    strictPort: true,
    proxy: apiProxy,
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
    proxy: apiProxy,
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler|react-router)/, priority: 30 },
            { name: 'mui', test: /node_modules[\\/]@mui/, priority: 20 },
            { name: 'vendor', test: /node_modules[\\/]/, priority: 10 },
          ],
        },
      },
    },
  },
});
