// eslint.config.js
import babelEslintParser from '@babel/eslint-parser';
import reactPlugin from 'eslint-plugin-react';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig([
  {
    ignores: [
      'app/assets/builds/**',
      'public/assets/**',
      'public/vite*/**',
      'vendor/bundle/**',
    ],
  },
  {
    files: ['app/javascript/**/*.{js,jsx,mjs,cjs}'],
    languageOptions: {
      parser: babelEslintParser,
      parserOptions: {
        requireConfigFile: false,
        babelOptions: {
          presets: ['@babel/preset-react'],
        },
        ecmaVersion: 2026,
        sourceType: 'module',
      },
    },
    plugins: {
      react: reactPlugin,
    },
    rules: {
      'no-restricted-syntax': ['error', { selector: 'Program', message: 'Application source must use TypeScript (.ts or .tsx).' }],
      'react/react-in-jsx-scope': 'off',
      'react/jsx-uses-vars': 'error',
    },
  },
  {
    files: ['app/javascript/**/*.{ts,tsx}', 'test/**/*.{ts,tsx}', 'vite.config.ts', 'vitest.config.ts'],
    extends: [tseslint.configs.recommended],
    plugins: { react: reactPlugin },
    rules: {
      'react/react-in-jsx-scope': 'off',
      'react/jsx-uses-vars': 'error',
    },
  },
]);
