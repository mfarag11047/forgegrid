import { defineConfig } from 'vite';

const outDir = process.env.VITE_OUT_DIR || 'dist';
const base = process.env.VITE_BASE_PATH || './';

export default defineConfig({
  base,
  build: {
    outDir,
    emptyOutDir: true,
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: false,
  },
  preview: {
    host: '127.0.0.1',
    port: 5174,
    strictPort: true,
  },
});
