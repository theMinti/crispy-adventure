import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode === 'single' ? [viteSingleFile()] : [],
  build: { target: 'esnext', outDir: mode === 'single' ? '../../dist-single' : '../../dist', emptyOutDir: true,
    // The demo is one self-contained file, so it leaves out the trade explorer and its large engine.
    ...(mode !== 'single' && { chunkSizeWarningLimit: 4000, rolldownOptions: { input: ['index.html', 'explore.html'].map(f => `${import.meta.dirname}/${f}`) } }) },
  server: { host: '127.0.0.1' },
}));
