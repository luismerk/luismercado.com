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
    files: ['app/javascript/**/*.{js,jsx}'],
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
      'no-unused-vars': ['warn', {
        varsIgnorePattern: '^(BrowserRouter|App|Routes|Route|Navigation|Home|Placeholder|NavLink)$'
      }],
      'react/react-in-jsx-scope': 'off',
      'react/jsx-uses-vars': 'error',
    },
  },
  {
    files: ['app/javascript/**/*.{ts,tsx}', 'test/**/*.{ts,tsx}', 'vite.config.ts'],
    extends: [tseslint.configs.recommended],
    plugins: { react: reactPlugin },
    rules: {
      'react/react-in-jsx-scope': 'off',
      'react/jsx-uses-vars': 'error',
    },
  },
]);
