import { defineConfig } from 'vite';

// In dev, /api goes to the IRU server (server/, port 8787).
export default defineConfig({
  server: {
    proxy: { '/api': 'http://localhost:8787' },
    fs: { allow: ['..'] },
  },
});
