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
        <button class="tab-btn" :class="{ active: activeTab === 'captures' }" @click="activeTab = 'captures'">
          📸 捕获
        </button>
        <button class="tab-btn" :class="{ active: activeTab === 'monitors' }" @click="activeTab = 'monitors'; loadMonitors()">
          🔔 监控
          <span v-if="activeMonitorCount > 0" class="badge">{{ activeMonitorCount }}</span>
        </button>
        <button class="icon-btn" @click="toggleSettings" title="设置">
          ⚙️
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
        <button class="theme-btn" :class="{ active: isDarkMode }" @click="toggleTheme">
          {{ isDarkMode ? '🌙' : '☀️' }}
        </button>
      </div>
    </div>
    
    <!-- ========== 捕获列表 ========== -->
    <template v-if="activeTab === 'captures'">
      <!-- 搜索栏 -->
      <div class="search-bar">
        <input v-model="searchQuery" type="text" placeholder="🔍 搜索捕获..." class="search-input" />
      </div>
      
      <main class="content">
        <div v-if="filteredCaptures.length === 0" class="empty-state">
          <div class="empty-icon">{{ captures.length === 0 ? '🖼️' : '🔍' }}</div>
          <p>{{ captures.length === 0 ? '还没有捕获任何区域' : '没有找到匹配的捕获' }}</p>
          <p class="empty-hint">
            {{ captures.length === 0 ? '点击下方按钮开始捕获' : '尝试其他搜索词' }}
          </p>
        </div>
        
        <div v-else class="capture-grid" :style="{ gridTemplateColumns: `repeat(${gridColumns}, 1fr)` }">
          <div v-for="capture in filteredCaptures" :key="capture.id" class="capture-card" @click="openPreview(capture)">
            <div class="capture-image">
              <img :src="capture.imageData" :alt="capture.title || '捕获区域'" />
            </div>
            <div class="capture-info">
              <div v-if="editingId !== capture.id" class="capture-title" @click.stop="startEditing(capture)">
                {{ capture.title || '点击添加标题' }}
                <span class="edit-hint">✏️</span>
              </div>
              <input v-else v-model="editTitle" class="title-input" @blur="saveTitle(capture.id)" @keyup.enter="saveTitle(capture.id)" @click.stop autofocus />
              <div class="capture-source" :title="capture.tabUrl">
                🌐 {{ capture.tabTitle || '未知页面' }}
              </div>
              <div class="capture-time">{{ formatTime(capture.timestamp) }}</div>
            </div>
            <button class="delete-btn" @click.stop="deleteCapture(capture.id)" title="删除">🗑️</button>
          </div>
        </div>
      </main>
      
      <footer class="footer">
        <button class="capture-action-btn" @click="startCapture">
          <span class="icon">🎯</span>
          捕获当前 Tab
        </button>
        <button v-if="captures.length > 0" class="export-btn" @click="exportAll">
          📦 导出全部 ({{ captures.length }})
        </button>
      </footer>
    </template>
    
    <!-- ========== 监控列表 ========== -->
    <template v-else-if="activeTab === 'monitors'">
      <main class="content">
        <div v-if="monitors.length === 0" class="empty-state">
          <div class="empty-icon">🔔</div>
          <p>还没有设置任何监控</p>
          <p class="empty-hint">点击下方按钮添加监控区域</p>
        </div>
        
        <div v-else class="monitor-list">
          <div v-for="monitor in monitors" :key="monitor.id" class="monitor-card" :class="{ disabled: !monitor.enabled }">
            <div class="monitor-preview">
              <img :src="monitor.lastImageData || monitor.imageData" alt="监控预览" />
              <div class="monitor-overlay">
                <span class="status-dot" :class="{ active: monitor.enabled }"></span>
              </div>
            </div>
            <div class="monitor-info">
              <div class="monitor-name">
                {{ monitor.name || monitor.tabTitle || '未命名监控' }}
              </div>
              <div class="monitor-meta">
                <span>间隔: {{ monitor.intervalSeconds || 30 }}秒</span>
                <span>•</span>
                <span>变化: {{ monitor.history?.length || 0 }}次</span>
              </div>
              <div v-if="monitor.lastChangeAt" class="monitor-last-change">
                最后变化: {{ formatTime(monitor.lastChangeAt) }}
              </div>
            </div>
            <div class="monitor-actions">
              <button class="monitor-toggle" :class="{ active: monitor.enabled }" @click="toggleMonitor(monitor.id, !monitor.enabled)" :title="monitor.enabled ? '暂停监控' : '开启监控'">
                {{ monitor.enabled ? '⏸️' : '▶️' }}
              </button>
              <button class="monitor-toggle" @click="viewMonitorHistory(monitor.id)" title="查看历史">📊</button>
              <button class="monitor-toggle delete" @click="deleteMonitor(monitor.id)" title="删除">🗑️</button>
            </div>
          </div>
        </div>
      </main>
      
      <footer class="footer">
        <button class="capture-action-btn monitor-btn" @click="startMonitorSetup">
          <span class="icon">➕</span>
          添加新监控
        </button>
      </footer>
    </template>
    
    <!-- ========== 监控设置弹窗 ========== -->
    <div v-if="showMonitorSetup" class="modal" @click="showMonitorSetup = false">
      <div class="modal-content" @click.stop>
        <div class="modal-header">
          <h3>设置监控</h3>
          <button class="close-btn" @click="showMonitorSetup = false">×</button>
        </div>
        <div class="modal-body">
          <div class="form-group">
            <label>监控名称</label>
            <input v-model="newMonitor.name" type="text" placeholder="例如: 竞品价格监控" class="form-input" />
          </div>
          <div class="form-group">
            <label>检查间隔</label>
            <div class="interval-input-group">
              <input 
                v-model.number="newMonitor.intervalSeconds" 
                type="number" 
                min="5"
                max="3600"
                class="form-input interval-input"
              />
              <span class="interval-unit">秒</span>
              <span class="interval-hint">（5-3600秒）</span>
            </div>
          </div>
          <div class="form-group">
            <label>
              <input type="checkbox" v-model="newMonitor.notifyOnChange" />
              变化时发送通知
            </label>
          </div>
          <div v-if="newMonitor.imageData" class="monitor-preview-small">
            <img :src="newMonitor.imageData" alt="监控区域预览" />
          </div>
          <div v-if="newMonitor.region" class="monitor-region-info">
            区域: {{ newMonitor.region.width }} × {{ newMonitor.region.height }}
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn-secondary" @click="showMonitorSetup = false">取消</button>
          <button class="btn-primary" @click="saveNewMonitor">保存监控</button>
        </div>
      </div>
    </div>
    
    <!-- ========== 历史记录弹窗 ========== -->
    <div v-if="showHistory" class="modal" @click="showHistory = false">
      <div class="modal-content wide" @click.stop>
        <div class="modal-header">
          <h3>变化历史</h3>
          <button class="close-btn" @click="showHistory = false">×</button>
        </div>
        <div class="modal-body">
          <div v-if="selectedHistory.length === 0" class="empty-state">
            <p>暂无变化记录</p>
          </div>
          <div v-else class="history-grid">
            <div v-for="(snapshot, index) in selectedHistory" :key="index" class="history-item">
              <img :src="snapshot.imageData" alt="历史快照" />
              <div class="history-time">{{ formatDate(snapshot.timestamp) }}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
    
    <!-- 预览弹窗 -->
    <div v-if="previewingCapture" class="preview-modal" @click="closePreview">
      <div class="preview-content" @click.stop>
        <div class="preview-header">
          <input v-model="previewTitle" class="preview-title-input" placeholder="添加标题..." @blur="savePreviewTitle" />
          <button class="close-btn" @click="closePreview">×</button>
        </div>
        <div class="preview-image-wrapper">
          <img :src="previewingCapture.imageData" alt="预览" class="preview-image" @wheel.prevent="onImageZoom" />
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
const monitors = ref([])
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
const activeTab = ref('captures')

const showMonitorSetup = ref(false)
const showHistory = ref(false)
const newMonitor = ref({
  name: '',
  intervalSeconds: 30, // 默认 30 秒
  notifyOnChange: true,
  imageData: '',
  region: null,
  tabUrl: '',
  tabTitle: '',
  tabId: null
})
const selectedHistory = ref([])

const activeMonitorCount = computed(() => monitors.value.filter(m => m.enabled).length)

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

async function loadMonitors() {
  const result = await chrome.storage.local.get('monitors')
  monitors.value = result.monitors || []
}

async function saveSettings() {
  await chrome.storage.local.set({ settings: { gridColumns: gridColumns.value, isDarkMode: isDarkMode.value } })
}

async function loadSettings() {
  const result = await chrome.storage.local.get('settings')
  if (result.settings) {
    gridColumns.value = result.settings.gridColumns || '2'
    isDarkMode.value = result.settings.isDarkMode !== false
  }
}

function toggleSettings() { showSettings.value = !showSettings.value }
function toggleTheme() { isDarkMode.value = !isDarkMode.value; saveSettings() }

async function startCapture() {
  error.value = null
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  if (!tab) { showToast('无法获取当前标签页', 'error'); return }
  chrome.runtime.sendMessage({ action: 'captureAndSelect', tabId: tab.id, tabUrl: tab.url, tabTitle: tab.title })
}

async function startMonitorSetup() {
  error.value = null
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  if (!tab) { showToast('无法获取当前标签页', 'error'); return }
  newMonitor.value = { name: '', intervalSeconds: 30, notifyOnChange: true, imageData: '', region: null, tabUrl: tab.url, tabTitle: tab.title, tabId: tab.id }
  chrome.runtime.sendMessage({ action: 'startMonitorSetup', tabId: tab.id, tabUrl: tab.url, tabTitle: tab.title })
}

async function saveNewMonitor() {
  if (!newMonitor.value.region) { showToast('请先选择监控区域', 'error'); return }
  await chrome.runtime.sendMessage({ action: 'saveMonitor', monitor: {
    name: newMonitor.value.name,
    intervalSeconds: parseInt(newMonitor.value.intervalSeconds),
    notifyOnChange: newMonitor.value.notifyOnChange,
    imageData: newMonitor.value.imageData,
    region: newMonitor.value.region,
    tabUrl: newMonitor.value.tabUrl,
    tabTitle: newMonitor.value.tabTitle,
    tabId: newMonitor.value.tabId
  }})
  showMonitorSetup.value = false
  await loadMonitors()
  showToast('监控已添加！')
}

async function toggleMonitor(id, enabled) {
  await chrome.runtime.sendMessage({ action: 'toggleMonitor', id, enabled })
  await loadMonitors()
  showToast(enabled ? '监控已开启' : '监控已暂停')
}

async function deleteMonitor(id) {
  await chrome.runtime.sendMessage({ action: 'deleteMonitor', id })
  await loadMonitors()
  showToast('监控已删除')
}

async function viewMonitorHistory(id) {
  const result = await chrome.storage.local.get('monitors')
  const monitor = result.monitors?.find(m => m.id === id)
  selectedHistory.value = monitor?.history || []
  showHistory.value = true
}

function openPreview(capture) { previewingCapture.value = capture; previewTitle.value = capture.title || '' }
function closePreview() { previewingCapture.value = null }

async function savePreviewTitle() {
  if (!previewingCapture.value) return
  await chrome.runtime.sendMessage({ action: 'updateCapture', id: previewingCapture.value.id, updates: { title: previewTitle.value } })
  await loadCaptures()
  previewingCapture.value.title = previewTitle.value
}

function startEditing(capture) { editingId.value = capture.id; editTitle.value = capture.title || '' }

async function saveTitle(id) {
  if (editingId.value === id) {
    await chrome.runtime.sendMessage({ action: 'updateCapture', id, updates: { title: editTitle.value } })
    await loadCaptures()
    editingId.value = null
  }
}

async function deleteCapture(id) { await chrome.runtime.sendMessage({ action: 'deleteCapture', id }); await loadCaptures(); showToast('已删除') }
async function exportAll() { chrome.runtime.sendMessage({ action: 'exportAll' }) }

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
    await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })])
    showToast('已复制到剪贴板')
  } catch (e) { showToast('复制失败，请尝试下载', 'error') }
}

function openOriginal() { if (previewingCapture.value?.tabUrl) chrome.tabs.create({ url: previewingCapture.value.tabUrl }) }

let imageZoom = 1
function onImageZoom(e) {
  imageZoom += e.deltaY > 0 ? -0.1 : 0.1
  imageZoom = Math.max(0.5, Math.min(3, imageZoom))
  const img = document.querySelector('.preview-image')
  if (img) img.style.transform = `scale(${imageZoom})`
}

function showToast(message, type = 'success') {
  toast.value = { show: true, message, type }
  setTimeout(() => { toast.value.show = false }, 2500)
}

function formatTime(timestamp) {
  if (!timestamp) return '暂无'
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
  return new Date(timestamp).toLocaleString('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

chrome.runtime.onMessage.addListener((message) => {
  if (message.action === 'captureSaved') { loadCaptures(); showToast('区域已捕获！') }
  if (message.action === 'captureDeleted') { loadCaptures() }
  if (message.action === 'captureError') { error.value = message.message; showToast(message.message, 'error') }
  if (message.action === 'exportReady') {
    message.captures.forEach((capture, index) => {
      setTimeout(() => {
        const link = document.createElement('a')
        link.download = `${capture.title || 'capture-' + capture.id}.png`
        link.href = capture.imageData
        link.click()
      }, index * 300)
    })
    showToast(`开始下载 ${message.captures.length} 张图片...`)
  }
  if (message.action === 'monitorRegionSelected') {
    newMonitor.value.region = message.region
    newMonitor.value.imageData = message.imageData
    newMonitor.value.tabUrl = message.tabUrl
    newMonitor.value.tabTitle = message.tabTitle
    newMonitor.value.tabId = message.tabId
    showMonitorSetup.value = true
  }
  if (message.action === 'monitorChangeDetected') { loadMonitors() }
  if (message.action === 'monitorsSaved') { monitors.value = message.monitors }
  if (message.action === 'monitorDeleted' || message.action === 'monitorToggled') { loadMonitors() }
  if (message.action === 'monitorError') { error.value = message.message; showToast(message.message, 'error') }
  if (message.action === 'monitorsUpdated') { monitors.value = message.monitors; showToast('一个或多个监控已停止（关联页面已关闭）', 'error') }
})

onMounted(() => { loadSettings(); loadCaptures(); loadMonitors() })
</script>

<style>
* { margin: 0; padding: 0; box-sizing: border-box; }
body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; min-height: 100vh; }
.sidepanel { --bg-primary: #0f0f23; --bg-secondary: #1a1a2e; --bg-card: #1a1a2e; --border-color: #2d2d4a; --text-primary: #eee; --text-secondary: #888; --text-muted: #555; --accent: #00d4aa; --accent-hover: #00e6b8; --danger: #ff6b6b; display: flex; flex-direction: column; min-height: 100vh; background: var(--bg-primary); color: var(--text-primary); }
.sidepanel.dark-mode { --bg-primary: #0f0f23; --bg-secondary: #1a1a2e; --bg-card: #1a1a2e; --border-color: #2d2d4a; --text-primary: #eee; --text-secondary: #888; --text-muted: #555; --accent: #00d4aa; --accent-hover: #00e6b8; --danger: #ff6b6b; }
.sidepanel:not(.dark-mode) { --bg-primary: #f5f7fa; --bg-secondary: #ffffff; --bg-card: #ffffff; --border-color: #e2e8f0; --text-primary: #1a1a2e; --text-secondary: #64748b; --text-muted: #94a3b8; --accent: #00b894; --accent-hover: #00d4aa; --danger: #ef4444; }
.toast { position: fixed; top: 20px; left: 50%; transform: translateX(-50%); padding: 12px 24px; border-radius: 10px; z-index: 2000; font-size: 14px; font-weight: 500; box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3); }
.toast.success { background: var(--accent); color: #fff; }
.toast.error { background: var(--danger); color: #fff; }
.toast-enter-active, .toast-leave-active { transition: all 0.3s ease; }
.toast-enter-from, .toast-leave-to { opacity: 0; transform: translateX(-50%) translateY(-20px); }
.error-banner { background: var(--danger); color: #fff; padding: 10px 16px; font-size: 13px; cursor: pointer; text-align: center; }
.header { display: flex; justify-content: space-between; align-items: center; padding: 12px 16px; background: var(--bg-secondary); border-bottom: 1px solid var(--border-color); flex-wrap: wrap; gap: 8px; }
.header h1 { font-size: 16px; color: var(--accent); }
.header-actions { display: flex; gap: 6px; align-items: center; }
.tab-btn { background: none; border: 1px solid var(--border-color); border-radius: 6px; padding: 6px 10px; color: var(--text-secondary); font-size: 12px; cursor: pointer; transition: all 0.2s; display: flex; align-items: center; gap: 4px; }
.tab-btn.active { background: var(--accent); border-color: var(--accent); color: #fff; }
.tab-btn .badge { background: rgba(255,255,255,0.3); padding: 2px 6px; border-radius: 10px; font-size: 10px; }
.icon-btn { background: none; border: none; font-size: 14px; cursor: pointer; padding: 6px 8px; border-radius: 6px; transition: background 0.2s; }
.icon-btn:hover { background: var(--border-color); }
.settings-panel { background: var(--bg-secondary); padding: 12px 16px; border-bottom: 1px solid var(--border-color); display: flex; gap: 16px; }
.setting-item { display: flex; align-items: center; gap: 8px; font-size: 13px; }
.setting-item label { color: var(--text-secondary); }
.setting-item select { background: var(--bg-primary); border: 1px solid var(--border-color); border-radius: 6px; padding: 4px 8px; color: var(--text-primary); font-size: 12px; }
.theme-btn { background: none; border: 1px solid var(--border-color); border-radius: 6px; padding: 4px 8px; font-size: 14px; cursor: pointer; transition: all 0.2s; }
.theme-btn.active { background: var(--accent); border-color: var(--accent); }
.search-bar { padding: 10px 14px; background: var(--bg-secondary); border-bottom: 1px solid var(--border-color); }
.search-input { width: 100%; padding: 8px 12px; background: var(--bg-primary); border: 1px solid var(--border-color); border-radius: 8px; color: var(--text-primary); font-size: 13px; }
.search-input::placeholder { color: var(--text-muted); }
.search-input:focus { outline: none; border-color: var(--accent); }
.content { flex: 1; padding: 14px; overflow-y: auto; }
.empty-state { text-align: center; padding: 50px 20px; color: var(--text-secondary); }
.empty-icon { font-size: 40px; margin-bottom: 12px; }
.empty-hint { font-size: 12px; margin-top: 6px; color: var(--text-muted); }
.capture-grid { display: grid; gap: 10px; }
.capture-card { position: relative; background: var(--bg-card); border-radius: 10px; overflow: hidden; cursor: pointer; transition: transform 0.2s, box-shadow 0.2s; border: 1px solid var(--border-color); }
.capture-card:hover { transform: translateY(-3px); box-shadow: 0 6px 20px rgba(0, 0, 0, 0.3); }
.capture-image { width: 100%; aspect-ratio: 16/10; overflow: hidden; background: var(--bg-primary); }
.capture-image img { width: 100%; height: 100%; object-fit: cover; }
.capture-info { padding: 8px; }
.capture-title { font-size: 12px; font-weight: 600; color: var(--text-primary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; display: flex; align-items: center; gap: 4px; }
.edit-hint { font-size: 9px; opacity: 0; transition: opacity 0.2s; }
.capture-card:hover .edit-hint { opacity: 0.6; }
.title-input { width: 100%; padding: 4px 6px; background: var(--bg-primary); border: 1px solid var(--accent); border-radius: 4px; color: var(--text-primary); font-size: 12px; font-weight: 600; }
.capture-source { font-size: 10px; color: var(--text-secondary); margin-top: 3px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.capture-time { font-size: 9px; color: var(--text-muted); margin-top: 3px; }
.delete-btn { position: absolute; top: 5px; right: 5px; background: rgba(0, 0, 0, 0.7); border: none; border-radius: 5px; padding: 4px 6px; font-size: 10px; cursor: pointer; opacity: 0; transition: opacity 0.2s, background 0.2s; }
.capture-card:hover .delete-btn { opacity: 1; }
.delete-btn:hover { background: var(--danger); }
.footer { padding: 12px; background: var(--bg-secondary); border-top: 1px solid var(--border-color); display: flex; flex-direction: column; gap: 8px; }
.capture-action-btn { width: 100%; padding: 12px; background: linear-gradient(135deg, var(--accent), var(--accent-hover)); border: none; border-radius: 8px; color: #fff; font-size: 14px; font-weight: 600; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 6px; transition: transform 0.2s, box-shadow 0.2s; }
.capture-action-btn:hover { transform: translateY(-2px); box-shadow: 0 4px 16px rgba(0, 212, 170, 0.4); }
.monitor-btn { background: linear-gradient(135deg, #f59e0b, #d97706); }
.export-btn { width: 100%; padding: 10px; background: var(--bg-primary); border: 1px solid var(--border-color); border-radius: 8px; color: var(--text-primary); font-size: 13px; cursor: pointer; transition: all 0.2s; }
.export-btn:hover { border-color: var(--accent); color: var(--accent); }
.monitor-list { display: flex; flex-direction: column; gap: 10px; }
.monitor-card { display: flex; gap: 10px; background: var(--bg-card); border-radius: 10px; padding: 10px; border: 1px solid var(--border-color); }
.monitor-card.disabled { opacity: 0.6; }
.monitor-preview { position: relative; width: 80px; height: 60px; border-radius: 6px; overflow: hidden; flex-shrink: 0; background: var(--bg-primary); }
.monitor-preview img { width: 100%; height: 100%; object-fit: cover; }
.monitor-overlay { position: absolute; top: 3px; left: 3px; }
.status-dot { display: block; width: 8px; height: 8px; border-radius: 50%; background: var(--text-muted); }
.status-dot.active { background: var(--accent); box-shadow: 0 0 6px var(--accent); }
.monitor-info { flex: 1; min-width: 0; }
.monitor-name { font-size: 13px; font-weight: 600; color: var(--text-primary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.monitor-meta { font-size: 10px; color: var(--text-secondary); margin-top: 3px; display: flex; gap: 6px; }
.monitor-last-change { font-size: 10px; color: var(--text-muted); margin-top: 3px; }
.monitor-actions { display: flex; flex-direction: column; gap: 4px; }
.monitor-toggle { background: none; border: 1px solid var(--border-color); border-radius: 5px; padding: 4px 6px; font-size: 10px; cursor: pointer; transition: all 0.2s; }
.monitor-toggle:hover { border-color: var(--accent); }
.monitor-toggle.active { background: var(--accent); border-color: var(--accent); }
.monitor-toggle.delete:hover { background: var(--danger); border-color: var(--danger); }
.modal { position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0, 0, 0, 0.8); display: flex; align-items: center; justify-content: center; z-index: 1000; backdrop-filter: blur(4px); }
.modal-content { width: 90%; max-width: 400px; background: var(--bg-secondary); border-radius: 14px; overflow: hidden; }
.modal-content.wide { max-width: 600px; }
.modal-header { display: flex; justify-content: space-between; align-items: center; padding: 14px 16px; border-bottom: 1px solid var(--border-color); }
.modal-header h3 { font-size: 15px; color: var(--text-primary); }
.close-btn { background: none; border: none; font-size: 20px; color: var(--text-secondary); cursor: pointer; padding: 0 6px; }
.modal-body { padding: 16px; max-height: 60vh; overflow-y: auto; }
.modal-footer { display: flex; gap: 10px; padding: 14px 16px; border-top: 1px solid var(--border-color); }
.form-group { margin-bottom: 14px; }
.form-group label { display: block; font-size: 12px; color: var(--text-secondary); margin-bottom: 6px; }
.form-input, .form-select { width: 100%; padding: 10px 12px; background: var(--bg-primary); border: 1px solid var(--border-color); border-radius: 8px; color: var(--text-primary); font-size: 13px; }
.form-input:focus, .form-select:focus { outline: none; border-color: var(--accent); }
.form-group input[type="checkbox"] { margin-right: 6px; }
.monitor-preview-small { background: var(--bg-primary); border-radius: 8px; overflow: hidden; margin-top: 10px; }
.monitor-preview-small img { width: 100%; max-height: 120px; object-fit: contain; }
.monitor-region-info { font-size: 11px; color: var(--text-secondary); margin-top: 6px; text-align: center; }
.interval-input-group { display: flex; align-items: center; gap: 8px; }
.interval-input { width: 80px; text-align: center; }
.interval-unit { color: var(--text-secondary); font-size: 13px; }
.interval-hint { font-size: 10px; color: var(--text-muted); }
.btn-secondary, .btn-primary { flex: 1; padding: 10px; border-radius: 8px; font-size: 13px; font-weight: 600; cursor: pointer; transition: all 0.2s; }
.btn-secondary { background: var(--bg-primary); border: 1px solid var(--border-color); color: var(--text-primary); }
.btn-secondary:hover { border-color: var(--text-secondary); }
.btn-primary { background: var(--accent); border: none; color: #fff; }
.btn-primary:hover { opacity: 0.9; }
.history-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 10px; }
.history-item { background: var(--bg-card); border-radius: 8px; overflow: hidden; border: 1px solid var(--border-color); }
.history-item img { width: 100%; aspect-ratio: 16/10; object-fit: cover; }
.history-time { font-size: 10px; color: var(--text-secondary); padding: 6px; text-align: center; }
.preview-modal { position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0, 0, 0, 0.9); display: flex; align-items: center; justify-content: center; z-index: 1000; }
.preview-content { width: 90%; max-width: 800px; max-height: 90vh; background: var(--bg-secondary); border-radius: 14px; overflow: hidden; display: flex; flex-direction: column; }
.preview-header { display: flex; justify-content: space-between; align-items: center; padding: 12px 16px; border-bottom: 1px solid var(--border-color); }
.preview-title-input { flex: 1; padding: 8px 12px; background: var(--bg-primary); border: 1px solid var(--border-color); border-radius: 8px; color: var(--text-primary); font-size: 14px; }
.preview-title-input:focus { outline: none; border-color: var(--accent); }
.preview-image-wrapper { flex: 1; overflow: auto; background: var(--bg-primary); display: flex; align-items: center; justify-content: center; }
.preview-image { max-width: 100%; max-height: 55vh; transition: transform 0.2s; cursor: zoom-in; }
.preview-meta { padding: 10px 16px; display: flex; justify-content: space-between; font-size: 11px; color: var(--text-secondary); border-top: 1px solid var(--border-color); }
.preview-actions { display: flex; justify-content: center; gap: 10px; padding: 12px 16px; border-top: 1px solid var(--border-color); }
.preview-actions button { padding: 8px 16px; background: var(--bg-primary); border: 1px solid var(--border-color); border-radius: 8px; color: var(--text-primary); font-size: 13px; cursor: pointer; transition: all 0.2s; }
.preview-actions button:hover { border-color: var(--accent); color: var(--accent); }
</style>
