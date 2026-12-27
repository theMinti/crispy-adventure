import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode === 'single' ? [viteSingleFile()] : [],
  build: { target: 'es2022', outDir: mode === 'single' ? '../../dist-single' : '../../dist', emptyOutDir: true },
  server: { host: '127.0.0.1' },
}));
