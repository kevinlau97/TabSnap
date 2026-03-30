<template>
  <div class="sidepanel" :class="{ 'dark-mode': isDarkMode }">
    <!-- Toast 通知 -->
    <Transition name="toast">
      <div v-if="toast.show" class="toast" :class="toast.type">
        {{ toast.message }}
      </div>
    </Transition>
    
    <!-- 错误提示 -->
    <div v-if="error" class="error-banner" @click="error = null">
      ❌ {{ error }}
    </div>
    
    <header class="header">
      <h1>📸 TabSnap</h1>
      <div class="header-actions">
        <button class="icon-btn" @click="toggleSettings" title="设置">
          ⚙️
        </button>
        <button class="icon-btn" @click="loadCaptures" title="刷新">
          🔄
        </button>
      </div>
    </header>
    
    <!-- 设置面板 -->
    <div v-if="showSettings" class="settings-panel">
      <div class="setting-item">
        <label>布局</label>
        <select v-model="gridColumns" @change="saveSettings">
          <option value="1">1 列</option>
          <option value="2">2 列</option>
          <option value="3">3 列</option>
        </select>
      </div>
      <div class="setting-item">
        <label>主题</label>
        <button 
          class="theme-btn" 
          :class="{ active: isDarkMode }"
          @click="toggleTheme"
        >
          {{ isDarkMode ? '🌙' : '☀️' }}
        </button>
      </div>
    </div>
    
    <!-- 搜索栏 -->
    <div class="search-bar">
      <input 
        v-model="searchQuery" 
        type="text" 
        placeholder="🔍 搜索捕获..."
        class="search-input"
      />
    </div>
    
    <main class="content">
      <div v-if="filteredCaptures.length === 0" class="empty-state">
        <div class="empty-icon">{{ captures.length === 0 ? '🖼️' : '🔍' }}</div>
        <p>{{ captures.length === 0 ? '还没有捕获任何区域' : '没有找到匹配的捕获' }}</p>
        <p class="empty-hint">
          {{ captures.length === 0 ? '点击下方按钮开始捕获' : '尝试其他搜索词' }}
        </p>
      </div>
      
      <div 
        v-else 
        class="capture-grid"
        :style="{ gridTemplateColumns: `repeat(${gridColumns}, 1fr)` }"
      >
        <div 
          v-for="capture in filteredCaptures" 
          :key="capture.id" 
          class="capture-card"
          @click="openPreview(capture)"
        >
          <div class="capture-image">
            <img :src="capture.imageData" :alt="capture.title || '捕获区域'" />
          </div>
          <div class="capture-info">
            <div 
              v-if="editingId !== capture.id" 
              class="capture-title"
              @click.stop="startEditing(capture)"
            >
              {{ capture.title || '点击添加标题' }}
              <span class="edit-hint">✏️</span>
            </div>
            <input 
              v-else
              v-model="editTitle"
              class="title-input"
              @blur="saveTitle(capture.id)"
              @keyup.enter="saveTitle(capture.id)"
              @click.stop
              autofocus
            />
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
      <button 
        v-if="captures.length > 0" 
        class="export-btn"
        @click="exportAll"
      >
        📦 导出全部 ({{ captures.length }})
      </button>
    </footer>
    
    <!-- 预览弹窗 -->
    <div v-if="previewingCapture" class="preview-modal" @click="closePreview">
      <div class="preview-content" @click.stop>
        <div class="preview-header">
          <input 
            v-model="previewTitle"
            class="preview-title-input"
            placeholder="添加标题..."
            @blur="savePreviewTitle"
          />
          <button class="close-btn" @click="closePreview">×</button>
        </div>
        <div class="preview-image-wrapper">
          <img 
            :src="previewingCapture.imageData" 
            alt="预览" 
            class="preview-image"
            @wheel.prevent="onImageZoom"
          />
        </div>
        <div class="preview-meta">
          <span>🌐 {{ previewingCapture.tabTitle }}</span>
          <span>{{ formatDate(previewingCapture.timestamp) }}</span>
        </div>
        <div class="preview-actions">
          <button @click="downloadImage">📥 下载</button>
          <button @click="copyImage">📋 复制图像</button>
          <button @click="openOriginal">🔗 原页面</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'

const captures = ref([])
const previewingCapture = ref(null)
const previewTitle = ref('')
const searchQuery = ref('')
const gridColumns = ref('2')
const isDarkMode = ref(true)
const showSettings = ref(false)
const editingId = ref(null)
const editTitle = ref('')
const error = ref(null)
const toast = ref({ show: false, message: '', type: '' })

const filteredCaptures = computed(() => {
  if (!searchQuery.value) return captures.value
  const query = searchQuery.value.toLowerCase()
  return captures.value.filter(c => 
    (c.title || '').toLowerCase().includes(query) ||
    (c.tabTitle || '').toLowerCase().includes(query) ||
    (c.tabUrl || '').toLowerCase().includes(query)
  )
})

async function loadCaptures() {
  const result = await chrome.storage.local.get('captures')
  captures.value = result.captures || []
}

async function saveSettings() {
  await chrome.storage.local.set({ 
    settings: { 
      gridColumns: gridColumns.value,
      isDarkMode: isDarkMode.value 
    } 
  })
}

async function loadSettings() {
  const result = await chrome.storage.local.get('settings')
  if (result.settings) {
    gridColumns.value = result.settings.gridColumns || '2'
    isDarkMode.value = result.settings.isDarkMode !== false
  }
}

function toggleSettings() {
  showSettings.value = !showSettings.value
}

function toggleTheme() {
  isDarkMode.value = !isDarkMode.value
  saveSettings()
}

async function startCapture() {
  error.value = null
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  if (!tab) {
    showToast('无法获取当前标签页', 'error')
    return
  }
  
  chrome.runtime.sendMessage({
    action: 'captureAndSelect',
    tabId: tab.id,
    tabUrl: tab.url,
    tabTitle: tab.title
  })
}

function openPreview(capture) {
  previewingCapture.value = capture
  previewTitle.value = capture.title || ''
}

function closePreview() {
  previewingCapture.value = null
}

async function savePreviewTitle() {
  if (!previewingCapture.value) return
  await chrome.runtime.sendMessage({
    action: 'updateCapture',
    id: previewingCapture.value.id,
    updates: { title: previewTitle.value }
  })
  await loadCaptures()
  // 更新当前预览的标题
  previewingCapture.value.title = previewTitle.value
}

function startEditing(capture) {
  editingId.value = capture.id
  editTitle.value = capture.title || ''
}

async function saveTitle(id) {
  if (editingId.value === id) {
    await chrome.runtime.sendMessage({
      action: 'updateCapture',
      id,
      updates: { title: editTitle.value }
    })
    await loadCaptures()
    editingId.value = null
  }
}

async function deleteCapture(id) {
  await chrome.runtime.sendMessage({
    action: 'deleteCapture',
    id
  })
  await loadCaptures()
  showToast('已删除')
}

async function exportAll() {
  chrome.runtime.sendMessage({ action: 'exportAll' })
}

function downloadImage() {
  if (!previewingCapture.value) return
  const link = document.createElement('a')
  link.download = `${previewingCapture.value.title || 'tabsnap-' + previewingCapture.value.id}.png`
  link.href = previewingCapture.value.imageData
  link.click()
  showToast('开始下载...')
}

async function copyImage() {
  if (!previewingCapture.value) return
  
  try {
    const response = await fetch(previewingCapture.value.imageData)
    const blob = await response.blob()
    await navigator.clipboard.write([
      new ClipboardItem({ [blob.type]: blob })
    ])
    showToast('已复制到剪贴板')
  } catch (e) {
    showToast('复制失败，请尝试下载', 'error')
  }
}

function openOriginal() {
  if (previewingCapture.value?.tabUrl) {
    chrome.tabs.create({ url: previewingCapture.value.tabUrl })
  }
}

let imageZoom = 1
function onImageZoom(e) {
  imageZoom += e.deltaY > 0 ? -0.1 : 0.1
  imageZoom = Math.max(0.5, Math.min(3, imageZoom))
  const img = document.querySelector('.preview-image')
  if (img) img.style.transform = `scale(${imageZoom})`
}

function showToast(message, type = 'success') {
  toast.value = { show: true, message, type }
  setTimeout(() => {
    toast.value.show = false
  }, 2500)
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

function formatDate(timestamp) {
  return new Date(timestamp).toLocaleString('zh-CN', {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
  })
}

// 监听来自 background 的消息
chrome.runtime.onMessage.addListener((message) => {
  if (message.action === 'captureSaved') {
    loadCaptures()
    showToast('区域已捕获！')
  }
  
  if (message.action === 'captureDeleted') {
    loadCaptures()
  }
  
  if (message.action === 'captureError') {
    error.value = message.message
    showToast(message.message, 'error')
  }
  
  if (message.action === 'exportReady') {
    // 批量下载所有图片
    message.captures.forEach((capture, index) => {
      setTimeout(() => {
        const link = document.createElement('a')
        link.download = `${capture.title || 'capture-' + capture.id}.png`
        link.href = capture.imageData
        link.click()
      }, index * 300) // 间隔下载避免浏览器阻止
    })
    showToast(`开始下载 ${message.captures.length} 张图片...`)
  }
})

onMounted(() => {
  loadSettings()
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
  min-height: 100vh;
  transition: background 0.3s, color 0.3s;
}

/* 深色主题 */
.sidepanel {
  --bg-primary: #0f0f23;
  --bg-secondary: #1a1a2e;
  --bg-card: #1a1a2e;
  --border-color: #2d2d4a;
  --text-primary: #eee;
  --text-secondary: #888;
  --text-muted: #555;
  --accent: #00d4aa;
  --accent-hover: #00e6b8;
  --danger: #ff6b6b;
}

.sidepanel.dark-mode {
  --bg-primary: #0f0f23;
  --bg-secondary: #1a1a2e;
  --bg-card: #1a1a2e;
  --border-color: #2d2d4a;
  --text-primary: #eee;
  --text-secondary: #888;
  --text-muted: #555;
  --accent: #00d4aa;
  --accent-hover: #00e6b8;
  --danger: #ff6b6b;
}

/* 浅色主题 */
.sidepanel:not(.dark-mode) {
  --bg-primary: #f5f7fa;
  --bg-secondary: #ffffff;
  --bg-card: #ffffff;
  --border-color: #e2e8f0;
  --text-primary: #1a1a2e;
  --text-secondary: #64748b;
  --text-muted: #94a3b8;
  --accent: #00b894;
  --accent-hover: #00d4aa;
  --danger: #ef4444;
}

.sidepanel {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
  background: var(--bg-primary);
  color: var(--text-primary);
}

/* Toast */
.toast {
  position: fixed;
  top: 20px;
  left: 50%;
  transform: translateX(-50%);
  padding: 12px 24px;
  border-radius: 10px;
  z-index: 2000;
  font-size: 14px;
  font-weight: 500;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3);
}

.toast.success {
  background: var(--accent);
  color: #fff;
}

.toast.error {
  background: var(--danger);
  color: #fff;
}

.toast-enter-active, .toast-leave-active {
  transition: all 0.3s ease;
}

.toast-enter-from, .toast-leave-to {
  opacity: 0;
  transform: translateX(-50%) translateY(-20px);
}

/* 错误横幅 */
.error-banner {
  background: var(--danger);
  color: #fff;
  padding: 10px 16px;
  font-size: 13px;
  cursor: pointer;
  text-align: center;
}

.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 20px;
  background: var(--bg-secondary);
  border-bottom: 1px solid var(--border-color);
}

.header h1 {
  font-size: 18px;
  color: var(--accent);
}

.header-actions {
  display: flex;
  gap: 8px;
}

.icon-btn {
  background: none;
  border: none;
  font-size: 16px;
  cursor: pointer;
  padding: 6px 8px;
  border-radius: 6px;
  transition: background 0.2s;
}

.icon-btn:hover {
  background: var(--border-color);
}

/* 设置面板 */
.settings-panel {
  background: var(--bg-secondary);
  padding: 16px 20px;
  border-bottom: 1px solid var(--border-color);
  display: flex;
  gap: 20px;
}

.setting-item {
  display: flex;
  align-items: center;
  gap: 10px;
}

.setting-item label {
  font-size: 13px;
  color: var(--text-secondary);
}

.setting-item select {
  background: var(--bg-primary);
  border: 1px solid var(--border-color);
  border-radius: 6px;
  padding: 6px 10px;
  color: var(--text-primary);
  font-size: 13px;
}

.theme-btn {
  background: none;
  border: 1px solid var(--border-color);
  border-radius: 6px;
  padding: 6px 10px;
  font-size: 16px;
  cursor: pointer;
  transition: all 0.2s;
}

.theme-btn.active {
  background: var(--accent);
  border-color: var(--accent);
}

/* 搜索栏 */
.search-bar {
  padding: 12px 16px;
  background: var(--bg-secondary);
  border-bottom: 1px solid var(--border-color);
}

.search-input {
  width: 100%;
  padding: 10px 14px;
  background: var(--bg-primary);
  border: 1px solid var(--border-color);
  border-radius: 8px;
  color: var(--text-primary);
  font-size: 14px;
}

.search-input::placeholder {
  color: var(--text-muted);
}

.search-input:focus {
  outline: none;
  border-color: var(--accent);
}

.content {
  flex: 1;
  padding: 16px;
  overflow-y: auto;
}

.empty-state {
  text-align: center;
  padding: 60px 20px;
  color: var(--text-secondary);
}

.empty-icon {
  font-size: 48px;
  margin-bottom: 16px;
}

.empty-hint {
  font-size: 13px;
  margin-top: 8px;
  color: var(--text-muted);
}

.capture-grid {
  display: grid;
  gap: 12px;
}

.capture-card {
  position: relative;
  background: var(--bg-card);
  border-radius: 12px;
  overflow: hidden;
  cursor: pointer;
  transition: transform 0.2s, box-shadow 0.2s;
  border: 1px solid var(--border-color);
}

.capture-card:hover {
  transform: translateY(-4px);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.3);
}

.capture-image {
  width: 100%;
  aspect-ratio: 16/10;
  overflow: hidden;
  background: var(--bg-primary);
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
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  display: flex;
  align-items: center;
  gap: 6px;
}

.edit-hint {
  font-size: 10px;
  opacity: 0;
  transition: opacity 0.2s;
}

.capture-card:hover .edit-hint {
  opacity: 0.6;
}

.title-input, .preview-title-input {
  width: 100%;
  padding: 6px 8px;
  background: var(--bg-primary);
  border: 1px solid var(--accent);
  border-radius: 4px;
  color: var(--text-primary);
  font-size: 13px;
  font-weight: 600;
}

.title-input:focus {
  outline: none;
}

.capture-source {
  font-size: 11px;
  color: var(--text-secondary);
  margin-top: 4px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.capture-time {
  font-size: 10px;
  color: var(--text-muted);
  margin-top: 4px;
}

.delete-btn {
  position: absolute;
  top: 6px;
  right: 6px;
  background: rgba(0, 0, 0, 0.7);
  border: none;
  border-radius: 6px;
  padding: 6px 8px;
  font-size: 12px;
  cursor: pointer;
  opacity: 0;
  transition: opacity 0.2s, background 0.2s;
}

.capture-card:hover .delete-btn {
  opacity: 1;
}

.delete-btn:hover {
  background: var(--danger);
}

.footer {
  padding: 16px;
  background: var(--bg-secondary);
  border-top: 1px solid var(--border-color);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.capture-action-btn {
  width: 100%;
  padding: 14px;
  background: linear-gradient(135deg, var(--accent), var(--accent-hover));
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

.export-btn {
  width: 100%;
  padding: 12px;
  background: var(--bg-primary);
  border: 1px solid var(--border-color);
  border-radius: 10px;
  color: var(--text-primary);
  font-size: 14px;
  cursor: pointer;
  transition: all 0.2s;
}

.export-btn:hover {
  border-color: var(--accent);
  color: var(--accent);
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
  backdrop-filter: blur(4px);
}

.preview-content {
  width: 90vw;
  max-width: 900px;
  max-height: 90vh;
  background: var(--bg-secondary);
  border-radius: 16px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.preview-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 20px;
  border-bottom: 1px solid var(--border-color);
}

.preview-title-input {
  flex: 1;
  padding: 8px 12px;
  background: var(--bg-primary);
  border: 1px solid var(--border-color);
  border-radius: 8px;
  color: var(--text-primary);
  font-size: 15px;
}

.preview-title-input:focus {
  outline: none;
  border-color: var(--accent);
}

.close-btn {
  background: none;
  border: none;
  font-size: 24px;
  color: var(--text-secondary);
  cursor: pointer;
  padding: 0 8px;
  transition: color 0.2s;
}

.close-btn:hover {
  color: var(--text-primary);
}

.preview-image-wrapper {
  flex: 1;
  overflow: auto;
  background: var(--bg-primary);
  display: flex;
  align-items: center;
  justify-content: center;
}

.preview-image {
  max-width: 100%;
  max-height: 60vh;
  transition: transform 0.2s;
  cursor: zoom-in;
}

.preview-meta {
  padding: 12px 20px;
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: var(--text-secondary);
  border-top: 1px solid var(--border-color);
}

.preview-actions {
  display: flex;
  justify-content: center;
  gap: 12px;
  padding: 16px 20px;
  border-top: 1px solid var(--border-color);
}

.preview-actions button {
  padding: 10px 20px;
  background: var(--bg-primary);
  border: 1px solid var(--border-color);
  border-radius: 8px;
  color: var(--text-primary);
  font-size: 14px;
  cursor: pointer;
  transition: all 0.2s;
}

.preview-actions button:hover {
  border-color: var(--accent);
  color: var(--accent);
}
</style>
