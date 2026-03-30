// Background Service Worker for TabSnap

const MIN_CHROME_VERSION_FOR_SIDEPANEL = 114
const UNSUPPORTED_URL_PATTERNS = ['chrome://', 'chrome-extension://', 'about:', 'file://', 'view-source:']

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
      // 低版本 Chrome，通知用户
      chrome.runtime.sendMessage({
        action: 'showNotification',
        type: 'error',
        message: `需要 Chrome ${MIN_CHROME_VERSION_FOR_SIDEPANEL}+ 版本才能使用侧边栏。当前版本不支持。`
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
})

// 捕获 Tab 并让用户选择区域
async function handleCaptureAndSelect({ tabId, tabUrl, tabTitle }) {
  try {
    // 检查 URL 是否支持截图
    if (!isUrlSupported(tabUrl)) {
      chrome.runtime.sendMessage({
        action: 'captureError',
        error: 'UNSUPPORTED_URL',
        message: '此类型的页面无法截图。请尝试在普通网页上使用。'
      })
      return
    }
    
    // 截取 Tab 可见区域
    const imageDataUrl = await chrome.tabs.captureVisibleTab(tabId, {
      format: 'png'
    })
    
    if (!imageDataUrl) {
      chrome.runtime.sendMessage({
        action: 'captureError',
        error: 'SCREENSHOT_FAILED',
        message: '截图失败，请重试。'
      })
      return
    }
    
    // 先注入 content script（如果未注入）
    try {
      await chrome.tabs.sendMessage(tabId, { action: 'ping' })
    } catch (e) {
      // Content script 未注入，尝试注入
      try {
        await chrome.scripting.executeScript({
          target: { tabId },
          files: ['src/content/content.js']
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
    
    // 发送截图给 content script 进行选区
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

// 处理用户选择的区域
async function handleRegionSelected({ region, imageData, tabUrl, tabTitle }, sender) {
  try {
    // 在 background 中裁剪图像
    const croppedImage = await cropImage(imageData, region)
    
    // 创建捕获对象
    const capture = {
      id: generateId(),
      timestamp: Date.now(),
      tabId: sender.tab?.id,
      tabUrl,
      tabTitle,
      imageData: croppedImage,
      region,
      title: '' // 用户可编辑的标题
    }
    
    // 保存
    await saveCapture(capture)
    
    // 通知 sidepanel
    chrome.runtime.sendMessage({ action: 'captureSaved', capture })
  } catch (error) {
    console.error('保存失败:', error)
    chrome.runtime.sendMessage({
      action: 'captureError',
      error: 'SAVE_FAILED',
      message: '保存失败，请重试。'
    })
  }
}

// 保存捕获到 storage
async function saveCapture(capture) {
  const result = await chrome.storage.local.get('captures')
  const captures = result.captures || []
  
  // 添加到开头
  captures.unshift(capture)
  
  // 限制最大数量 (100)
  if (captures.length > 100) {
    captures.length = 100
  }
  
  await chrome.storage.local.set({ captures })
}

// 更新捕获（用于重命名等）
async function updateCapture(id, updates) {
  const result = await chrome.storage.local.get('captures')
  const captures = result.captures || []
  
  const index = captures.findIndex(c => c.id === id)
  if (index !== -1) {
    captures[index] = { ...captures[index], ...updates }
    await chrome.storage.local.set({ captures })
  }
}

// 删除捕获
async function deleteCapture(id) {
  const result = await chrome.storage.local.get('captures')
  const captures = result.captures || []
  
  const filtered = captures.filter(c => c.id !== id)
  await chrome.storage.local.set({ captures: filtered })
  
  chrome.runtime.sendMessage({ action: 'captureDeleted', id })
}

// 导出所有捕获为 ZIP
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
  
  // 由于 Chrome extension 无法直接创建 ZIP，
  // 我们将所有图片以 data URL 形式返回，让 sidepanel 处理下载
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

// 裁剪图像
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

// 生成唯一 ID
function generateId() {
  return 'capture_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9)
}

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
