import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'path'
import { existsSync, cpSync, mkdirSync, writeFileSync, readFileSync } from 'fs'

export default defineConfig({
  plugins: [
    vue(),
    {
      name: 'chrome-extension',
      closeBundle() {
        const rootDir = __dirname
        const distDir = resolve(rootDir, 'dist')
        
        // 1. 复制 service-worker
        const swSrc = resolve(rootDir, 'src/background/service-worker.js')
        const swDest = resolve(distDir, 'background.js')
        mkdirSync(resolve(distDir), { recursive: true })
        cpSync(swSrc, swDest)
        console.log('✅ Copied background.js')
        
        // 2. 复制 content script
        const csSrc = resolve(rootDir, 'src/content/content.js')
        const csDest = resolve(distDir, 'content.js')
        cpSync(csSrc, csDest)
        console.log('✅ Copied content.js')
        
        // 3. 处理 popup.html - 替换路径为相对路径
        const popupSrc = resolve(rootDir, 'dist/src/popup/index.html')
        if (existsSync(popupSrc)) {
          let html = readFileSync(popupSrc, 'utf8')
          // 替换绝对路径为相对路径
          html = html.replace('"/popup.js"', '"./popup.js"')
          html = html.replace('"/chunks/', '"./chunks/')
          html = html.replace('"/assets/', '"./assets/')
          html = html.replace(/"\/assets\//g, '"./assets/')
          writeFileSync(resolve(distDir, 'popup.html'), html)
          console.log('✅ Created popup.html with relative paths')
        }
        
        // 4. 处理 sidepanel.html - 替换路径为相对路径
        const sidepanelSrc = resolve(rootDir, 'dist/src/sidepanel/index.html')
        if (existsSync(sidepanelSrc)) {
          let html = readFileSync(sidepanelSrc, 'utf8')
          html = html.replace('"/sidepanel.js"', '"./sidepanel.js"')
          html = html.replace('"/chunks/', '"./chunks/')
          html = html.replace('"/assets/', '"./assets/')
          writeFileSync(resolve(distDir, 'sidepanel.html'), html)
          console.log('✅ Created sidepanel.html with relative paths')
        }
        
        // 5. 生成 SVG 图标
        const iconsDir = resolve(distDir, 'icons')
        mkdirSync(iconsDir, { recursive: true })
        
        const svg16 = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16"><rect width="16" height="16" rx="3" fill="#00d4aa"/><text x="8" y="12" font-size="10" text-anchor="middle" fill="white">T</text></svg>`
        const svg48 = `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48"><rect width="48" height="48" rx="8" fill="#00d4aa"/><text x="24" y="34" font-size="28" text-anchor="middle" fill="white">T</text></svg>`
        const svg128 = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128"><rect width="128" height="128" rx="20" fill="#00d4aa"/><text x="64" y="92" font-size="80" text-anchor="middle" fill="white">T</text></svg>`
        
        writeFileSync(resolve(iconsDir, 'icon16.svg'), svg16)
        writeFileSync(resolve(iconsDir, 'icon48.svg'), svg48)
        writeFileSync(resolve(iconsDir, 'icon128.svg'), svg128)
        console.log('✅ Created SVG icons')
        
        // 6. 复制 manifest.json
        const manifestSrc = resolve(rootDir, 'public/manifest.json')
        const manifestDest = resolve(distDir, 'manifest.json')
        cpSync(manifestSrc, manifestDest)
        console.log('✅ Copied manifest.json')
        
        // 7. 清理多余的 src 目录
        const srcDir = resolve(distDir, 'src')
        if (existsSync(srcDir)) {
          // 保留，Chrome 不会加载它
        }
        
        console.log('🎉 Build completed!')
      }
    }
  ],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        popup: resolve(__dirname, 'src/popup/index.html'),
        sidepanel: resolve(__dirname, 'src/sidepanel/index.html'),
        background: resolve(__dirname, 'src/background/index.html'),
        content: resolve(__dirname, 'src/content/index.html')
      },
      output: {
        entryFileNames: '[name].js',
        chunkFileNames: 'chunks/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]'
      }
    }
  }
})
