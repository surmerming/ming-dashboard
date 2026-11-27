import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const entry = fileURLToPath(new URL('./src/adapters/harness.tsx', import.meta.url));
const outDir = fileURLToPath(new URL('../../adapters/deepseek-harness/build-client', import.meta.url));

export default defineConfig({
  plugins: [react()],
  // 宿主浏览器环境没有 Node 的 process，React 源码里的 process.env.NODE_ENV 必须在构建期替换掉
  define: {
    'process.env.NODE_ENV': JSON.stringify('production'),
  },
  build: {
    outDir,
    emptyOutDir: true,
    cssCodeSplit: false,
    lib: {
      entry,
      formats: ['iife'],
      name: 'MingDashboardHarnessClient',
      fileName: () => 'client.js',
    },
    rollupOptions: {
      output: { inlineDynamicImports: true },
    },
  },
});
