import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { phoneAssets } from './scripts/build/phone.mjs';
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode === 'single' ? [viteSingleFile()] : [phoneAssets()],
  build: { outDir: mode === 'single' ? 'dist-single' : 'dist', chunkSizeWarningLimit: 2000 },
}));
