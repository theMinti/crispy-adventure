import { defineConfig } from 'vite';
export default defineConfig({ base: './', build: { target: 'es2022', chunkSizeWarningLimit: 4000 }, server: { host: '127.0.0.1', port: 5200, hmr: false, watch: { ignored: ['**/shots/**', '**/public/**'] } } });
