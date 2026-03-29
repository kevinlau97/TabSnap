// Background Service Worker for TabSnap

// 监听来自 sidepanel 或 popup 的消息
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'openSidePanel') {
    chrome.sidePanel.open({ windowId: chrome.windows.WINDOW_ID_CURRENT })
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
})

// 捕获 Tab 并让用户选择区域
async function handleCaptureAndSelect({ tabId, tabUrl, tabTitle }) {
  try {
    // 截取 Tab 可见区域
    const imageDataUrl = await chrome.tabs.captureVisibleTab(tabId, {
      format: 'png'
    })
    
    if (!imageDataUrl) {
      console.error('截图失败')
      return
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
      region
    }
    
    // 保存
    await saveCapture(capture)
    
    // 通知 sidepanel
    chrome.runtime.sendMessage({ action: 'captureSaved', capture })
  } catch (error) {
    console.error('保存失败:', error)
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

console.log('TabSnap Background Service Worker 已启动')
