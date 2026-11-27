import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/build/**',
      '**/build-output/**',
      '**/.venv/**',
      '**/__pycache__/**',
      '**/*.d.ts',
      'pnpm-lock.yaml',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['apps/frontend/src/**/*.{ts,tsx}'],
    languageOptions: {
      globals: globals.browser,
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.flat.recommended.rules,
      // 现有代码普遍采用「effect 内加载数据并 setState」的模式，该新规则会要求大幅重构，暂关闭
      'react-hooks/set-state-in-effect': 'off',
      'react-refresh/only-export-components': 'warn',
    },
  },
  {
    files: ['scripts/**/*.mjs', '*.config.{js,mjs,ts}', 'apps/frontend/*.config.ts'],
    languageOptions: {
      globals: globals.node,
    },
  },
  {
    files: ['adapters/deepseek-harness/lib/**/*.js', 'adapters/deepseek-harness/*.js'],
    languageOptions: {
      globals: globals.node,
    },
  },
  prettier,
);
