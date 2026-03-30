// Content Script - 选区覆盖层

let overlay = null
let selectionBox = null
let isSelecting = false
let startX = 0, startY = 0
let currentImageData = null
let currentTabInfo = null
let isMonitorSetup = false

// 预览窗口拖拽状态
let isPreviewDragging = false
let previewDragOffset = { x: 0, y: 0 }

// 监听来自 background 的消息
chrome.runtime.onMessage.addListener((message) => {
  if (message.action === 'startSelection') {
    startSelection(message.imageData, message.tabUrl, message.tabTitle, message.isMonitorSetup)
  }
  if (message.action === 'ping') {
    // Content script 已就绪
  }
})

// 开始选区
function startSelection(imageData, tabUrl, tabTitle, monitorSetup = false) {
  currentImageData = imageData
  currentTabInfo = { tabUrl, tabTitle }
  isMonitorSetup = monitorSetup
  
  // 创建覆盖层
  createOverlay()
}

// 显示 Toast 提示
function showToast(message, duration = 2000) {
  const existing = document.getElementById('tabsnap-toast')
  if (existing) existing.remove()
  
  const toast = document.createElement('div')
  toast.id = 'tabsnap-toast'
  toast.textContent = message
  toast.style.cssText = `
    position: fixed;
    bottom: 20px;
    left: 50%;
    transform: translateX(-50%);
    background: rgba(0, 0, 0, 0.85);
    color: #fff;
    padding: 12px 24px;
    border-radius: 8px;
    z-index: 2147483650;
    font-size: 14px;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
    animation: tabsnap-toast-in 0.2s ease-out;
  `
  
  // 添加动画样式
  if (!document.getElementById('tabsnap-toast-styles')) {
    const style = document.createElement('style')
    style.id = 'tabsnap-toast-styles'
    style.textContent = `
      @keyframes tabsnap-toast-in {
        from { opacity: 0; transform: translateX(-50%) translateY(20px); }
        to { opacity: 1; transform: translateX(-50%) translateY(0); }
      }
    `
    document.head.appendChild(style)
  }
  
  document.body.appendChild(toast)
  
  setTimeout(() => {
    toast.style.opacity = '0'
    toast.style.transition = 'opacity 0.3s'
    setTimeout(() => toast.remove(), 300)
  }, duration)
}

// 创建透明覆盖层
function createOverlay() {
  // 如果已存在，先移除
  removeOverlay()
  
  overlay = document.createElement('div')
  overlay.id = 'tabsnap-overlay'
  overlay.style.cssText = `
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.4);
    cursor: crosshair;
    z-index: 2147483647;
    user-select: none;
  `
  
  // 预览窗口（显示完整截图，可拖拽）
  const previewWindow = document.createElement('div')
  previewWindow.id = 'tabsnap-preview'
  previewWindow.style.cssText = `
    position: fixed;
    top: 10px;
    right: 10px;
    max-width: 280px;
    max-height: 180px;
    border: 2px solid #00d4aa;
    border-radius: 10px;
    overflow: hidden;
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.6), 0 0 0 1px rgba(0, 212, 170, 0.2);
    z-index: 2147483648;
    background: #1a1a2e;
    padding: 8px;
    cursor: move;
    user-select: none;
  `
  previewWindow.innerHTML = `
    <img id="tabsnap-preview-img" src="${currentImageData}" style="width:100%;height:auto;display:block;border-radius:4px;" />
    <div id="tabsnap-preview-hint" style="color:#00d4aa;font-size:11px;margin-top:8px;text-align:center;text-shadow:0 1px 2px rgba(0,0,0,0.5);">
      🎯 拖拽选择区域 · ESC 取消
    </div>
  `
  
  // 预览窗口拖拽事件
  previewWindow.addEventListener('mousedown', (e) => {
    if (e.target.id !== 'tabsnap-preview-img') {
      isPreviewDragging = true
      const rect = previewWindow.getBoundingClientRect()
      previewDragOffset.x = e.clientX - rect.left
      previewDragOffset.y = e.clientY - rect.top
      e.preventDefault()
    }
  })
  
  // 选区框
  selectionBox = document.createElement('div')
  selectionBox.id = 'tabsnap-selection-box'
  selectionBox.style.cssText = `
    position: absolute;
    border: 2px dashed #00d4aa;
    background: rgba(0, 212, 170, 0.15);
    box-shadow: 0 0 0 9999px rgba(0, 0, 0, 0.4);
    pointer-events: none;
    z-index: 2147483648;
    display: none;
  `
  
  // 尺寸提示
  const sizeHint = document.createElement('div')
  sizeHint.id = 'tabsnap-size-hint'
  sizeHint.style.cssText = `
    position: absolute;
    background: rgba(0, 0, 0, 0.9);
    color: #00d4aa;
    padding: 6px 10px;
    border-radius: 6px;
    font-size: 12px;
    font-family: 'SF Mono', Monaco, monospace;
    pointer-events: none;
    white-space: nowrap;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
    display: none;
  `
  
  overlay.appendChild(selectionBox)
  document.body.appendChild(overlay)
  document.body.appendChild(previewWindow)
  document.body.appendChild(sizeHint)
  
  // 事件监听
  overlay.addEventListener('mousedown', onMouseDown)
  overlay.addEventListener('mousemove', onMouseMove)
  overlay.addEventListener('mouseup', onMouseUp)
  document.addEventListener('mousemove', onPreviewDrag)
  document.addEventListener('mouseup', onPreviewDragEnd)
  
  // ESC 取消
  document.addEventListener('keydown', onKeyDown)
}

// 预览窗口拖拽移动
function onPreviewDrag(e) {
  if (!isPreviewDragging) return
  
  const preview = document.getElementById('tabsnap-preview')
  if (preview) {
    preview.style.left = (e.clientX - previewDragOffset.x) + 'px'
    preview.style.top = (e.clientY - previewDragOffset.y) + 'px'
    preview.style.right = 'auto'
  }
}

// 预览窗口拖拽结束
function onPreviewDragEnd() {
  isPreviewDragging = false
}

// 鼠标按下
function onMouseDown(e) {
  // 忽略预览窗口内的点击
  const preview = document.getElementById('tabsnap-preview')
  if (preview && preview.contains(e.target)) {
    return
  }
  
  isSelecting = true
  startX = e.clientX
  startY = e.clientY
  
  selectionBox.style.left = startX + 'px'
  selectionBox.style.top = startY + 'px'
  selectionBox.style.width = '0px'
  selectionBox.style.height = '0px'
  selectionBox.style.display = 'block'
  
  const hint = document.getElementById('tabsnap-size-hint')
  if (hint) hint.style.display = 'block'
}

// 鼠标移动
function onMouseMove(e) {
  // 处理预览窗口拖拽
  if (isPreviewDragging) return
  
  if (!isSelecting) return
  
  const currentX = e.clientX
  const currentY = e.clientY
  
  const left = Math.min(startX, currentX)
  const top = Math.min(startY, currentY)
  const width = Math.abs(currentX - startX)
  const height = Math.abs(currentY - startY)
  
  selectionBox.style.left = left + 'px'
  selectionBox.style.top = top + 'px'
  selectionBox.style.width = width + 'px'
  selectionBox.style.height = height + 'px'
  
  // 更新尺寸提示
  const hint = document.getElementById('tabsnap-size-hint')
  if (hint) {
    hint.style.left = (left + width + 12) + 'px'
    hint.style.top = (top + height + 12) + 'px'
    hint.textContent = `${width} × ${height}`
  }
}

// 鼠标松开
function onMouseUp(e) {
  if (!isSelecting) return
  isSelecting = false
  
  const endX = e.clientX
  const endY = e.clientY
  
  const region = {
    x: Math.min(startX, endX),
    y: Math.min(startY, endY),
    width: Math.abs(endX - startX),
    height: Math.abs(endY - startY)
  }
  
  // 确保选区有足够大小
  if (region.width > 10 && region.height > 10) {
    // 发送选区给 background
    chrome.runtime.sendMessage({
      action: 'regionSelected',
      region,
      imageData: currentImageData,
      tabUrl: currentTabInfo.tabUrl,
      tabTitle: currentTabInfo.tabTitle,
      isMonitorSetup
    })
    
    removeOverlay()
    
    if (isMonitorSetup) {
      showToast('✅ 监控区域已选择！', 1500)
    } else {
      showToast('✅ 区域已捕获！', 1500)
    }
  }
}

// 按键事件
function onKeyDown(e) {
  if (e.key === 'Escape') {
    showToast('已取消', 1500)
    removeOverlay()
  }
}

// 移除覆盖层
function removeOverlay() {
  const overlay = document.getElementById('tabsnap-overlay')
  const preview = document.getElementById('tabsnap-preview')
  const hint = document.getElementById('tabsnap-size-hint')
  
  if (overlay) overlay.remove()
  if (preview) preview.remove()
  if (hint) hint.remove()
  
  isSelecting = false
  isPreviewDragging = false
  
  document.removeEventListener('keydown', onKeyDown)
  document.removeEventListener('mousemove', onPreviewDrag)
  document.removeEventListener('mouseup', onPreviewDragEnd)
}

console.log('TabSnap Content Script 已加载')
