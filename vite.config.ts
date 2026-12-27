import { defineConfig } from 'vite'
import autoprefixer from 'autoprefixer'
import React from '@vitejs/plugin-react'
import Rails from 'vite-plugin-rails'

export default defineConfig({
  root: 'app/javascript',
  plugins: [
    Rails({
      fullReload: {
        additionalPaths: ['config/routes.rb', 'app/views/**/*'],
        delay: 200,
      },
    }),
    React(),
  ],
  css: { postcss: { plugins: [autoprefixer()] } },
  server: {
    host: 'localhost',
    port: 3036,
    hmr: {
      protocol: 'ws',
      host: 'localhost',
      port: 3036
    }
  },
  build: {
    outDir: '../../public/vite',
    emptyOutDir: true
  }
})
