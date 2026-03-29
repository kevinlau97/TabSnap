// Content Script - 选区覆盖层

let overlay = null
let selectionBox = null
let isSelecting = false
let startX = 0, startY = 0
let currentImageData = null
let currentTabInfo = null

// 监听来自 background 的消息
chrome.runtime.onMessage.addListener((message) => {
  if (message.action === 'startSelection') {
    startSelection(message.imageData, message.tabUrl, message.tabTitle)
  }
})

// 开始选区
function startSelection(imageData, tabUrl, tabTitle) {
  currentImageData = imageData
  currentTabInfo = { tabUrl, tabTitle }
  
  // 创建覆盖层
  createOverlay()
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
  
  // 预览窗口（显示完整截图）
  const previewWindow = document.createElement('div')
  previewWindow.id = 'tabsnap-preview'
  previewWindow.style.cssText = `
    position: fixed;
    top: 10px;
    right: 10px;
    max-width: 300px;
    max-height: 200px;
    border: 2px solid #00d4aa;
    border-radius: 8px;
    overflow: hidden;
    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.5);
    z-index: 2147483648;
    background: #1a1a2e;
    padding: 8px;
  `
  previewWindow.innerHTML = `
    <img src="${currentImageData}" style="width:100%;height:auto;display:block;" />
    <div style="color:#fff;font-size:12px;margin-top:8px;text-align:center;">
      拖拽选择区域 · 按 ESC 取消
    </div>
  `
  
  // 选区框
  selectionBox = document.createElement('div')
  selectionBox.id = 'tabsnap-selection-box'
  selectionBox.style.cssText = `
    position: absolute;
    border: 2px dashed #00d4aa;
    background: rgba(0, 212, 170, 0.1);
    pointer-events: none;
    z-index: 2147483648;
  `
  
  // 尺寸提示
  const sizeHint = document.createElement('div')
  sizeHint.id = 'tabsnap-size-hint'
  sizeHint.style.cssText = `
    position: absolute;
    background: rgba(0, 0, 0, 0.8);
    color: #00d4aa;
    padding: 4px 8px;
    border-radius: 4px;
    font-size: 12px;
    font-family: monospace;
    pointer-events: none;
    white-space: nowrap;
  `
  
  overlay.appendChild(selectionBox)
  document.body.appendChild(overlay)
  document.body.appendChild(previewWindow)
  document.body.appendChild(sizeHint)
  
  // 事件监听
  overlay.addEventListener('mousedown', onMouseDown)
  overlay.addEventListener('mousemove', onMouseMove)
  overlay.addEventListener('mouseup', onMouseUp)
  
  // ESC 取消
  document.addEventListener('keydown', onKeyDown)
}

// 鼠标按下
function onMouseDown(e) {
  isSelecting = true
  startX = e.clientX
  startY = e.clientY
  
  selectionBox.style.left = startX + 'px'
  selectionBox.style.top = startY + 'px'
  selectionBox.style.width = '0px'
  selectionBox.style.height = '0px'
  selectionBox.style.display = 'block'
}

// 鼠标移动
function onMouseMove(e) {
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
    hint.style.left = (left + width + 10) + 'px'
    hint.style.top = (top + height + 10) + 'px'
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
      tabTitle: currentTabInfo.tabTitle
    })
    
    removeOverlay()
  }
}

// 按键事件
function onKeyDown(e) {
  if (e.key === 'Escape') {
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
  
  document.removeEventListener('keydown', onKeyDown)
}

console.log('TabSnap Content Script 已加载')
