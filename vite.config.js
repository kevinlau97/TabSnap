import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'path'
import { readFileSync, writeFileSync, mkdirSync, existsSync, cpSync } from 'fs'

export default defineConfig({
  plugins: [
    vue(),
    {
      name: 'chrome-extension',
      closeBundle() {
        // 复制 static 文件到 dist
        const staticSrc = resolve(__dirname, 'src')
        const distSrc = resolve(__dirname, 'dist/src')
        
        // 复制 service-worker
        const swSrc = resolve(staticSrc, 'background/service-worker.js')
        const swDest = resolve(distSrc, 'background/background.js')
        if (existsSync(swSrc)) {
          mkdirSync(resolve(distSrc, 'background'), { recursive: true })
          cpSync(swSrc, swDest)
        }
        
        // 复制 content script
        const csSrc = resolve(staticSrc, 'content/content.js')
        const csDest = resolve(distSrc, 'content/content.js')
        if (existsSync(csSrc)) {
          mkdirSync(resolve(distSrc, 'content'), { recursive: true })
          cpSync(csSrc, csDest)
        }
        
        // 复制 icons 目录
        const iconsSrc = resolve(__dirname, 'public/icons')
        const iconsDest = resolve(__dirname, 'dist/icons')
        if (existsSync(iconsSrc)) {
          cpSync(iconsSrc, iconsDest, { recursive: true })
        }
      }
    }
  ],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        background: resolve(__dirname, 'src/background/index.html'),
        sidepanel: resolve(__dirname, 'src/sidepanel/index.html'),
        popup: resolve(__dirname, 'src/popup/index.html'),
        content: resolve(__dirname, 'src/content/index.html')
      },
      output: {
        entryFileNames: '[name]/[name].js',
        chunkFileNames: 'chunks/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]'
      }
    }
  }
})
