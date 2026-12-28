import prettierConfig from 'eslint-config-prettier/flat';
import reactPlugin from 'eslint-plugin-react';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig([
  {
    ignores: [
      'app/assets/builds/**',
      'public/assets/**',
      'public/vite*/**',
      'vendor/**',
      'node_modules/**',
      'coverage/**',
      'tmp/**',
    ],
  },
  {
    files: ['**/*.{js,jsx,mjs,cjs}'],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: {
        ecmaFeatures: { jsx: true },
        ecmaVersion: 'latest',
        sourceType: 'module',
      },
    },
    plugins: {
      react: reactPlugin,
    },
    rules: {
      'no-restricted-syntax': ['error', { selector: 'Program', message: 'First-party source must use TypeScript (.ts or .tsx).' }],
      'react/react-in-jsx-scope': 'off',
      'react/jsx-uses-vars': 'error',
    },
  },
  {
    files: ['**/*.{ts,tsx,mts,cts}'],
    extends: [tseslint.configs.recommended],
    plugins: { react: reactPlugin },
    rules: {
      'react/react-in-jsx-scope': 'off',
      'react/jsx-uses-vars': 'error',
    },
  },
  {
    files: ['app/javascript/**/*.{ts,tsx}'],
    rules: {
      // Readability debt is reported first; promote to errors after cleanup.
      'max-lines': ['warn', { max: 400, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['warn', { max: 100, skipBlankLines: true, skipComments: true }],
      'complexity': ['warn', 15],
      'max-depth': ['warn', 3],
      'max-params': ['warn', 4],
      'no-nested-ternary': 'warn',
      'one-var': ['warn', 'never'],
    },
  },
  prettierConfig,
  {
    files: ['app/javascript/**/*.{ts,tsx}'],
    rules: {
      // Prettier's printWidth is a preference; retain the explicit line-length audit.
      'max-len': ['warn', { code: 120, ignoreUrls: true, ignoreRegExpLiterals: true }],
      'max-statements-per-line': ['warn', { max: 1 }],
      'curly': ['warn', 'all'],
      'max-len': ['warn', { code: 120, ignoreUrls: true, ignoreRegExpLiterals: true }],
      'max-statements-per-line': ['warn', { max: 1 }],
      'curly': ['warn', 'all'],
    },
  },
]);
