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
      'max-len': ['warn', { code: 120, ignoreUrls: true, ignoreRegExpLiterals: true }],
      'max-lines': ['warn', { max: 400, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['warn', { max: 100, skipBlankLines: true, skipComments: true }],
      'complexity': ['warn', 15],
      'max-depth': ['warn', 3],
      'max-params': ['warn', 4],
      'no-nested-ternary': 'warn',
      'one-var': ['warn', 'never'],
      'max-statements-per-line': ['warn', { max: 1 }],
      'curly': ['warn', 'all'],
    },
  },
  {
    files: ['app/javascript/**/*.tsx'],
    rules: {
      'react/jsx-max-props-per-line': ['warn', { maximum: 1, when: 'multiline' }],
      'react/jsx-first-prop-new-line': ['warn', 'multiline'],
      'react/jsx-closing-bracket-location': ['warn', 'line-aligned'],
      // JSX text whitespace is significant; avoid unsafe automatic fixes.
      'react/jsx-one-expression-per-line': 'off',
      'react/jsx-wrap-multilines': ['warn', { declaration: 'parens-new-line', assignment: 'parens-new-line', return: 'parens-new-line', arrow: 'parens-new-line', condition: 'parens-new-line', logical: 'parens-new-line', prop: 'parens-new-line' }],
    },
  },
]);
