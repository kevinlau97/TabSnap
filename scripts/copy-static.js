// 复制静态文件到 dist
import { existsSync, cpSync, mkdirSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const rootDir = resolve(__dirname, '..')
const distDir = resolve(rootDir, 'dist')

// 复制 service-worker
const swSrc = resolve(rootDir, 'src/background/service-worker.js')
const swDest = resolve(distDir, 'src/background/background.js')
if (existsSync(swSrc)) {
  mkdirSync(resolve(distDir, 'src/background'), { recursive: true })
  cpSync(swSrc, swDest)
  console.log('✅ Copied service-worker.js')
}

// 复制 content script
const csSrc = resolve(rootDir, 'src/content/content.js')
const csDest = resolve(distDir, 'src/content/content.js')
if (existsSync(csSrc)) {
  mkdirSync(resolve(distDir, 'src/content'), { recursive: true })
  cpSync(csSrc, csDest)
  console.log('✅ Copied content.js')
}

// 复制 icons
const iconsSrc = resolve(rootDir, 'public/icons')
const iconsDest = resolve(rootDir, 'dist/icons')
if (existsSync(iconsSrc)) {
  mkdirSync(iconsDest, { recursive: true })
  cpSync(iconsSrc, iconsDest, { recursive: true })
  console.log('✅ Copied icons')
} else {
  // 创建默认图标目录
  mkdirSync(iconsDest, { recursive: true })
  console.log('⚠️ Icons directory not found, created empty icons folder')
}

console.log('🎉 Build completed!')
