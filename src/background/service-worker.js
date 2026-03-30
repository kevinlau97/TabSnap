// Background Service Worker for TabSnap

const MIN_CHROME_VERSION_FOR_SIDEPANEL = 114
const UNSUPPORTED_URL_PATTERNS = ['chrome://', 'chrome-extension://', 'about:', 'file://', 'view-source:']
const MAX_MONITORS = 50
const MAX_HISTORY_PER_MONITOR = 20
const DEFAULT_INTERVAL_SECONDS = 30 // 默认轮询间隔

// 检查 Chrome 版本是否支持 Side Panel
function isSidePanelSupported() {
  const match = navigator.userAgent.match(/Chrome\/(\d+)/)
  if (match) {
    return parseInt(match[1]) >= MIN_CHROME_VERSION_FOR_SIDEPANEL
  }
  return false
}

// 检查 URL 是否支持截图
function isUrlSupported(url) {
  return !UNSUPPORTED_URL_PATTERNS.some(pattern => url.startsWith(pattern))
}

// 监听来自 sidepanel 或 popup 的消息
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'openSidePanel') {
    if (isSidePanelSupported()) {
      chrome.sidePanel.open({ windowId: chrome.windows.WINDOW_ID_CURRENT })
    } else {
      chrome.runtime.sendMessage({
        action: 'showNotification',
        type: 'error',
        message: `需要 Chrome ${MIN_CHROME_VERSION_FOR_SIDEPANEL}+ 版本才能使用侧边栏。`
      })
    }
    return
  }
  
  if (message.action === 'captureAndSelect') {
    handleCaptureAndSelect(message)
    return
  }
  
  if (message.action === 'regionSelected') {
    handleRegionSelected(message, sender)
    return
  }
  
  if (message.action === 'saveCapture') {
    saveCapture(message.capture)
    return
  }
  
  if (message.action === 'updateCapture') {
    updateCapture(message.id, message.updates)
    return
  }
  
  if (message.action === 'deleteCapture') {
    deleteCapture(message.id)
    return
  }
  
  if (message.action === 'exportAll') {
    exportAllCaptures()
    return
  }
  
  // 监控相关
  if (message.action === 'startMonitorSetup') {
    handleMonitorSetup(message)
    return
  }
  
  if (message.action === 'saveMonitor') {
    saveMonitor(message.monitor)
    return
  }
  
  if (message.action === 'getMonitors') {
    getMonitors().then(monitors => {
      chrome.runtime.sendMessage({ action: 'monitorsList', monitors })
    })
    return
  }
  
  if (message.action === 'deleteMonitor') {
    deleteMonitor(message.id)
    return
  }
  
  if (message.action === 'toggleMonitor') {
    toggleMonitor(message.id, message.enabled)
    return
  }
  
  if (message.action === 'getMonitorSnapshots') {
    getMonitorSnapshots(message.id).then(snapshots => {
      chrome.runtime.sendMessage({ action: 'monitorSnapshots', monitorId: message.id, snapshots })
    })
    return
  }
})

// ========== 截图功能 ==========

async function handleCaptureAndSelect({ tabId, tabUrl, tabTitle }) {
  try {
    if (!isUrlSupported(tabUrl)) {
      chrome.runtime.sendMessage({
        action: 'captureError',
        error: 'UNSUPPORTED_URL',
        message: '此类型的页面无法截图。'
      })
      return
    }
    
    const imageDataUrl = await chrome.tabs.captureVisibleTab(tabId, { format: 'png' })
    
    if (!imageDataUrl) {
      chrome.runtime.sendMessage({
        action: 'captureError',
        error: 'SCREENSHOT_FAILED',
        message: '截图失败，请重试。'
      })
      return
    }
    
    try {
      await chrome.tabs.sendMessage(tabId, { action: 'ping' })
    } catch (e) {
      try {
        await chrome.scripting.executeScript({
          target: { tabId },
          files: ['content.js']
        })
      } catch (injectError) {
        chrome.runtime.sendMessage({
          action: 'captureError',
          error: 'INJECTION_FAILED',
          message: '无法在页面上启动选择工具。'
        })
        return
      }
    }
    
    chrome.tabs.sendMessage(tabId, {
      action: 'startSelection',
      imageData: imageDataUrl,
      tabUrl,
      tabTitle
    })
  } catch (error) {
    console.error('截图错误:', error)
    chrome.runtime.sendMessage({
      action: 'captureError',
      error: 'UNKNOWN',
      message: '发生未知错误，请重试。'
    })
  }
}

async function handleRegionSelected({ region, imageData, tabUrl, tabTitle, isMonitorSetup }, sender) {
  try {
    const croppedImage = await cropImage(imageData, region)
    
    if (isMonitorSetup) {
      // 监控设置模式 - 返回选区信息给 sidepanel
      chrome.runtime.sendMessage({
        action: 'monitorRegionSelected',
        region,
        imageData: croppedImage,
        tabUrl,
        tabTitle,
        tabId: sender.tab?.id
      })
    } else {
      // 普通捕获模式
      const capture = {
        id: generateId(),
        timestamp: Date.now(),
        tabId: sender.tab?.id,
        tabUrl,
        tabTitle,
        imageData: croppedImage,
        region,
        title: ''
      }
      await saveCapture(capture)
      chrome.runtime.sendMessage({ action: 'captureSaved', capture })
    }
  } catch (error) {
    console.error('处理选区失败:', error)
    chrome.runtime.sendMessage({
      action: 'captureError',
      error: 'SAVE_FAILED',
      message: '保存失败，请重试。'
    })
  }
}

async function handleMonitorSetup({ tabId, tabUrl, tabTitle }) {
  try {
    if (!isUrlSupported(tabUrl)) {
      chrome.runtime.sendMessage({
        action: 'captureError',
        error: 'UNSUPPORTED_URL',
        message: '此类型的页面无法监控。'
      })
      return
    }
    
    const imageDataUrl = await chrome.tabs.captureVisibleTab(tabId, { format: 'png' })
    
    if (!imageDataUrl) {
      chrome.runtime.sendMessage({
        action: 'captureError',
        error: 'SCREENSHOT_FAILED',
        message: '截图失败，请重试。'
      })
      return
    }
    
    try {
      await chrome.tabs.sendMessage(tabId, { action: 'ping' })
    } catch (e) {
      try {
        await chrome.scripting.executeScript({
          target: { tabId },
          files: ['content.js']
        })
      } catch (injectError) {
        chrome.runtime.sendMessage({
          action: 'captureError',
          error: 'INJECTION_FAILED',
          message: '无法在页面上启动选择工具。'
        })
        return
      }
    }
    
    chrome.tabs.sendMessage(tabId, {
      action: 'startSelection',
      imageData: imageDataUrl,
      tabUrl,
      tabTitle,
      isMonitorSetup: true
    })
  } catch (error) {
    console.error('监控设置错误:', error)
    chrome.runtime.sendMessage({
      action: 'captureError',
      error: 'UNKNOWN',
      message: '发生未知错误，请重试。'
    })
  }
}

// ========== 存储操作 ==========

async function saveCapture(capture) {
  const result = await chrome.storage.local.get('captures')
  const captures = result.captures || []
  captures.unshift(capture)
  if (captures.length > 100) captures.length = 100
  await chrome.storage.local.set({ captures })
}

async function updateCapture(id, updates) {
  const result = await chrome.storage.local.get('captures')
  const captures = result.captures || []
  const index = captures.findIndex(c => c.id === id)
  if (index !== -1) {
    captures[index] = { ...captures[index], ...updates }
    await chrome.storage.local.set({ captures })
  }
}

async function deleteCapture(id) {
  const result = await chrome.storage.local.get('captures')
  const captures = result.captures || []
  const filtered = captures.filter(c => c.id !== id)
  await chrome.storage.local.set({ captures: filtered })
  chrome.runtime.sendMessage({ action: 'captureDeleted', id })
}

async function exportAllCaptures() {
  const result = await chrome.storage.local.get('captures')
  const captures = result.captures || []
  
  if (captures.length === 0) {
    chrome.runtime.sendMessage({
      action: 'exportComplete',
      success: false,
      message: '没有可导出的捕获。'
    })
    return
  }
  
  chrome.runtime.sendMessage({
    action: 'exportReady',
    captures: captures.map(c => ({
      id: c.id,
      title: c.title || c.tabTitle || 'untitled',
      imageData: c.imageData,
      timestamp: c.timestamp
    }))
  })
}

// ========== 监控功能 ==========

// 存储每个监控的定时器
const monitorTimers = {}

// 监听 Tab 关闭，停止关联的监控
chrome.tabs.onRemoved.addListener(async (tabId) => {
  const monitors = await getMonitors()
  const affectedMonitors = monitors.filter(m => m.tabId === tabId)
  
  for (const monitor of affectedMonitors) {
    stopMonitorTimer(monitor.id)
    console.log(`监控 ${monitor.id}: 关联 Tab ${tabId} 已关闭，已停止`)
  }
  
  // 更新存储，禁用这些监控
  if (affectedMonitors.length > 0) {
    const updatedMonitors = monitors.map(m => {
      if (m.tabId === tabId) {
        m.enabled = false
      }
      return m
    })
    await chrome.storage.local.set({ monitors: updatedMonitors })
    
    // 通知 side panel
    chrome.runtime.sendMessage({ action: 'monitorsUpdated', monitors: updatedMonitors })
  }
})

async function getMonitors() {
  const result = await chrome.storage.local.get('monitors')
  return result.monitors || []
}

async function saveMonitor(monitor) {
  const monitors = await getMonitors()
  
  // 验证间隔范围
  if (monitor.intervalSeconds < 5 || monitor.intervalSeconds > 3600) {
    chrome.runtime.sendMessage({
      action: 'monitorError',
      error: 'INVALID_INTERVAL',
      message: '间隔必须在 5-3600 秒之间。'
    })
    return
  }
  
  // 检查数量限制
  if (!monitor.id && monitors.length >= MAX_MONITORS) {
    chrome.runtime.sendMessage({
      action: 'monitorError',
      error: 'MAX_REACHED',
      message: `最多只能添加 ${MAX_MONITORS} 个监控区域。`
    })
    return
  }
  
  const isNew = !monitor.id
  const existingIndex = monitors.findIndex(m => m.id === monitor.id)
  
  if (existingIndex !== -1) {
    monitors[existingIndex] = { ...monitors[existingIndex], ...monitor }
  } else {
    monitors.push({
      id: generateId(),
      ...monitor,
      enabled: true,
      lastHash: '',
      lastImageData: '',
      history: [],
      createdAt: Date.now(),
      lastCheckAt: 0
    })
  }
  
  await chrome.storage.local.set({ monitors })
  chrome.runtime.sendMessage({ action: 'monitorsSaved', monitors })
  
  // 如果是新监控且已启用，启动定时器
  if (isNew && monitors[monitors.length - 1].enabled) {
    startMonitorTimer(monitors[monitors.length - 1])
  }
}

async function deleteMonitor(id) {
  // 停止该监控的定时器
  stopMonitorTimer(id)
  
  const monitors = await getMonitors()
  const filtered = monitors.filter(m => m.id !== id)
  await chrome.storage.local.set({ monitors: filtered })
  chrome.runtime.sendMessage({ action: 'monitorDeleted', id })
}

async function toggleMonitor(id, enabled) {
  const monitors = await getMonitors()
  const monitor = monitors.find(m => m.id === id)
  if (monitor) {
    monitor.enabled = enabled
    await chrome.storage.local.set({ monitors })
    
    if (enabled) {
      // 立即执行一次检查
      await checkMonitorOnce(monitor)
      // 启动定时器
      startMonitorTimer(monitor)
    } else {
      // 停止定时器
      stopMonitorTimer(id)
    }
    
    chrome.runtime.sendMessage({ action: 'monitorToggled', id, enabled })
  }
}

async function getMonitorSnapshots(monitorId) {
  const monitors = await getMonitors()
  const monitor = monitors.find(m => m.id === monitorId)
  return monitor?.history || []
}

// ========== 每个监控独立的定时器 ==========

function startMonitorTimer(monitor) {
  // 先停止已有的定时器
  stopMonitorTimer(monitor.id)
  
  if (!monitor.enabled) return
  
  const intervalMs = (monitor.intervalSeconds || 30) * 1000
  
  // 立即执行一次检查
  checkMonitorOnce(monitor)
  
  // 设置定时器
  monitorTimers[monitor.id] = setInterval(() => {
    checkMonitorOnce(monitor)
  }, intervalMs)
  
  console.log(`监控 ${monitor.id} 已启动，间隔 ${monitor.intervalSeconds} 秒`)
}

function stopMonitorTimer(monitorId) {
  if (monitorTimers[monitorId]) {
    clearInterval(monitorTimers[monitorId])
    delete monitorTimers[monitorId]
    console.log(`监控 ${monitorId} 已停止`)
  }
}

async function checkMonitorOnce(monitor) {
  if (!monitor.enabled) return
  
  try {
    // 获取 Tab
    let tabId = monitor.tabId
    if (!tabId) {
      // 尝试通过 URL 查找 Tab
      const tabs = await chrome.tabs.query({ url: monitor.tabUrl })
      if (tabs.length > 0) tabId = tabs[0].id
    }
    
    if (!tabId) {
      console.log(`监控 ${monitor.id}: 无法找到 Tab ${monitor.tabUrl}`)
      return
    }
    
    const tab = await chrome.tabs.get(tabId)
    if (!tab || !tab.url || !isUrlSupported(tab.url)) {
      console.log(`监控 ${monitor.id}: Tab 不可用`)
      return
    }
    
    // 截图
    const imageDataUrl = await chrome.tabs.captureVisibleTab(tabId, { format: 'png' })
    if (!imageDataUrl) return
    
    // 裁剪监控区域
    const regionImage = await cropImage(imageDataUrl, monitor.region)
    
    // 计算 Hash
    const hash = await computeSimpleHash(regionImage)
    
    // 更新最后检查时间
    const monitors = await getMonitors()
    const idx = monitors.findIndex(m => m.id === monitor.id)
    if (idx !== -1) {
      monitors[idx].lastCheckAt = Date.now()
      await chrome.storage.local.set({ monitors })
    }
    
    // 对比
    if (monitor.lastHash && hash !== monitor.lastHash) {
      await handleMonitorChange(monitor, regionImage, hash)
    } else if (!monitor.lastHash) {
      // 首次设置，保存初始状态
      await updateMonitorHash(monitor.id, hash, regionImage)
    }
  } catch (e) {
    console.error(`监控 ${monitor.id} 检查失败:`, e)
  }
}

async function handleMonitorChange(monitor, newImage, newHash) {
  const snapshot = {
    imageData: newImage,
    timestamp: Date.now()
  }
  
  // 更新监控记录
  const monitors = await getMonitors()
  const index = monitors.findIndex(m => m.id === monitor.id)
  if (index !== -1) {
    monitors[index].lastHash = newHash
    monitors[index].lastImageData = newImage
    monitors[index].history.unshift(snapshot)
    
    // 限制历史记录数量
    if (monitors[index].history.length > MAX_HISTORY_PER_MONITOR) {
      monitors[index].history.length = MAX_HISTORY_PER_MONITOR
    }
    
    await chrome.storage.local.set({ monitors })
    
    // 通知 sidepanel
    chrome.runtime.sendMessage({
      action: 'monitorChangeDetected',
      monitor: monitors[index]
    })
    
    // 发送系统通知
    if (monitor.notifyOnChange !== false) {
      chrome.notifications.create({
        type: 'basic',
        iconUrl: 'icons/icon48.svg',
        title: '🔔 区域变化检测',
        message: `"${monitor.name || monitor.tabTitle}" 区域发生了变化`,
        priority: 1
      })
    }
  }
}

async function updateMonitorHash(id, hash, imageData) {
  const monitors = await getMonitors()
  const index = monitors.findIndex(m => m.id === id)
  if (index !== -1) {
    monitors[index].lastHash = hash
    monitors[index].lastImageData = imageData
    await chrome.storage.local.set({ monitors })
  }
}

// 简单的 Hash 计算（用于快速比较）
async function computeSimpleHash(dataUrl) {
  // 使用简单的字符统计作为快速 hash
  // 实际场景可用 MD5 库
  const base64 = dataUrl.replace(/^data:image\/\w+;base64,/, '')
  // 取前 1000 个字符的某种运算作为近似 hash
  let hash = 0
  for (let i = 0; i < Math.min(base64.length, 1000); i++) {
    hash = ((hash << 5) - hash) + base64.charCodeAt(i)
    hash = hash & hash
  }
  return hash.toString(16)
}

// ========== 工具函数 ==========

async function cropImage(imageDataUrl, region) {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = region.width
      canvas.height = region.height
      const ctx = canvas.getContext('2d')
      ctx.drawImage(
        img,
        region.x, region.y, region.width, region.height,
        0, 0, region.width, region.height
      )
      resolve(canvas.toDataURL('image/png'))
    }
    img.src = imageDataUrl
  })
}

function generateId() {
  return 'id_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9)
}

// ========== 启动 ==========

// 恢复所有启用的监控定时器（Service Worker 重启后）
chrome.runtime.onStartup.addListener(async () => {
  console.log('浏览器启动，恢复所有监控...')
  const monitors = await getMonitors()
  for (const monitor of monitors) {
    if (monitor.enabled) {
      startMonitorTimer(monitor)
    }
  }
})

// Service Worker 安装时也恢复定时器
chrome.runtime.onInstalled.addListener(async () => {
  console.log('扩展安装/更新，恢复所有监控...')
  const monitors = await getMonitors()
  for (const monitor of monitors) {
    if (monitor.enabled) {
      startMonitorTimer(monitor)
    }
  }
})

// 注册全局快捷键
chrome.commands.onCommand.addListener((command) => {
  if (command === 'capture-region') {
    chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
      if (tabs[0]) {
        chrome.runtime.sendMessage({
          action: 'captureAndSelect',
          tabId: tabs[0].id,
          tabUrl: tabs[0].url,
          tabTitle: tabs[0].title
        })
      }
    })
  }
})

console.log('TabSnap Background Service Worker 已启动')
