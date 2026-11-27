import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const entry = fileURLToPath(new URL('./src/adapters/obsidian.ts', import.meta.url));
const outDir = fileURLToPath(new URL('../../adapters/obsidian/build-output', import.meta.url));

export default defineConfig({
  plugins: [react()],
  build: {
    outDir,
    emptyOutDir: true,
    cssCodeSplit: false,
    lib: {
      entry,
      formats: ['cjs'],
      fileName: () => 'main.js',
    },
    rollupOptions: {
      external: ['obsidian', 'electron'],
      output: { exports: 'default', inlineDynamicImports: true },
    },
  },
});
