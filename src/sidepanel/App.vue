<template>
  <div class="sidepanel">
    <header class="header">
      <h1>📸 TabSnap</h1>
      <button class="refresh-btn" @click="loadCaptures" title="刷新">
        🔄
      </button>
    </header>
    
    <main class="content">
      <div v-if="captures.length === 0" class="empty-state">
        <div class="empty-icon">🖼️</div>
        <p>还没有捕获任何区域</p>
        <p class="empty-hint">点击下方按钮开始捕获</p>
      </div>
      
      <div v-else class="capture-grid">
        <div 
          v-for="capture in captures" 
          :key="capture.id" 
          class="capture-card"
          @click="previewCapture(capture)"
        >
          <div class="capture-image">
            <img :src="capture.imageData" :alt="capture.title || '捕获区域'" />
          </div>
          <div class="capture-info">
            <div class="capture-title">{{ capture.title || '未命名' }}</div>
            <div class="capture-source" :title="capture.tabUrl">
              🌐 {{ capture.tabTitle || '未知页面' }}
            </div>
            <div class="capture-time">{{ formatTime(capture.timestamp) }}</div>
          </div>
          <button 
            class="delete-btn" 
            @click.stop="deleteCapture(capture.id)"
            title="删除"
          >
            🗑️
          </button>
        </div>
      </div>
    </main>
    
    <footer class="footer">
      <button class="capture-action-btn" @click="startCapture">
        <span class="icon">🎯</span>
        捕获当前 Tab
      </button>
    </footer>
    
    <!-- 预览弹窗 -->
    <div v-if="previewingCapture" class="preview-modal" @click="previewingCapture = null">
      <div class="preview-content" @click.stop>
        <img :src="previewingCapture.imageData" alt="预览" />
        <div class="preview-actions">
          <button @click="copyImage">📋 复制图像</button>
          <button @click="previewingCapture = null">关闭</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'

const captures = ref([])
const previewingCapture = ref(null)

async function loadCaptures() {
  const result = await chrome.storage.local.get('captures')
  captures.value = result.captures || []
}

async function startCapture() {
  // 获取当前活动 Tab
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  if (!tab) return
  
  // 发送消息给 background 进行截图
  chrome.runtime.sendMessage({
    action: 'captureAndSelect',
    tabId: tab.id,
    tabUrl: tab.url,
    tabTitle: tab.title
  })
}

function previewCapture(capture) {
  previewingCapture.value = capture
}

async function deleteCapture(id) {
  captures.value = captures.value.filter(c => c.id !== id)
  await chrome.storage.local.set({ captures: captures.value })
}

async function copyImage() {
  if (!previewingCapture.value) return
  
  // 创建 a 标签下载
  const link = document.createElement('a')
  link.download = `tabsnap-${previewingCapture.value.id}.png`
  link.href = previewingCapture.value.imageData
  link.click()
}

function formatTime(timestamp) {
  const diff = Date.now() - timestamp
  const minutes = Math.floor(diff / 60000)
  const hours = Math.floor(diff / 3600000)
  const days = Math.floor(diff / 86400000)
  
  if (minutes < 1) return '刚刚'
  if (minutes < 60) return `${minutes} 分钟前`
  if (hours < 24) return `${hours} 小时前`
  return `${days} 天前`
}

// 监听来自 background 的消息
chrome.runtime.onMessage.addListener((message) => {
  if (message.action === 'captureSaved') {
    loadCaptures()
  }
})

onMounted(() => {
  loadCaptures()
})
</script>

<style>
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  background: #0f0f23;
  color: #eee;
  min-height: 100vh;
}

.sidepanel {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
}

.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 20px;
  background: #1a1a2e;
  border-bottom: 1px solid #2d2d4a;
}

.header h1 {
  font-size: 18px;
  color: #00d4aa;
}

.refresh-btn {
  background: none;
  border: none;
  font-size: 18px;
  cursor: pointer;
  padding: 6px;
  border-radius: 6px;
  transition: background 0.2s;
}

.refresh-btn:hover {
  background: #2d2d4a;
}

.content {
  flex: 1;
  padding: 16px;
  overflow-y: auto;
}

.empty-state {
  text-align: center;
  padding: 60px 20px;
  color: #666;
}

.empty-icon {
  font-size: 48px;
  margin-bottom: 16px;
}

.empty-hint {
  font-size: 13px;
  margin-top: 8px;
}

.capture-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
}

.capture-card {
  position: relative;
  background: #1a1a2e;
  border-radius: 12px;
  overflow: hidden;
  cursor: pointer;
  transition: transform 0.2s, box-shadow 0.2s;
}

.capture-card:hover {
  transform: translateY(-4px);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
}

.capture-image {
  width: 100%;
  aspect-ratio: 16/10;
  overflow: hidden;
  background: #0f0f23;
}

.capture-image img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.capture-info {
  padding: 10px;
}

.capture-title {
  font-size: 13px;
  font-weight: 600;
  color: #fff;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.capture-source {
  font-size: 11px;
  color: #888;
  margin-top: 4px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.capture-time {
  font-size: 10px;
  color: #555;
  margin-top: 4px;
}

.delete-btn {
  position: absolute;
  top: 6px;
  right: 6px;
  background: rgba(0, 0, 0, 0.6);
  border: none;
  border-radius: 6px;
  padding: 6px 8px;
  font-size: 12px;
  cursor: pointer;
  opacity: 0;
  transition: opacity 0.2s;
}

.capture-card:hover .delete-btn {
  opacity: 1;
}

.footer {
  padding: 16px;
  background: #1a1a2e;
  border-top: 1px solid #2d2d4a;
}

.capture-action-btn {
  width: 100%;
  padding: 14px;
  background: linear-gradient(135deg, #00d4aa, #00b894);
  border: none;
  border-radius: 10px;
  color: #fff;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  transition: transform 0.2s, box-shadow 0.2s;
}

.capture-action-btn:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 20px rgba(0, 212, 170, 0.4);
}

.capture-action-btn .icon {
  font-size: 18px;
}

/* 预览弹窗 */
.preview-modal {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.9);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.preview-content {
  max-width: 90vw;
  max-height: 90vh;
}

.preview-content img {
  max-width: 100%;
  max-height: 80vh;
  border-radius: 8px;
}

.preview-actions {
  display: flex;
  justify-content: center;
  gap: 12px;
  margin-top: 16px;
}

.preview-actions button {
  padding: 10px 20px;
  background: #2d2d4a;
  border: none;
  border-radius: 8px;
  color: #fff;
  cursor: pointer;
  transition: background 0.2s;
}

.preview-actions button:hover {
  background: #3d3d5a;
}
</style>
