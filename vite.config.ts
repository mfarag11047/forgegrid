import { defineConfig } from 'vite';

const outDir = process.env.VITE_OUT_DIR || 'dist';

export default defineConfig({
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
