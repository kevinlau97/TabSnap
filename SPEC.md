# TabSnap - 页面区域捕获 Chrome 扩展

> 个人使用的标签页区域截图与监控工具

---

## 1. 概念与愿景

### 核心功能
在 Chrome 浏览器中，截取任意 Tab 页面中的任意区域（像截图一样框选），并在一个统一的看板界面中管理多个捕获区域。

### 使用场景
- **竞品监控**：截取多个竞品网站的特定区域（如价格、功能区）
- **设计灵感**：截取不同网站的 UI 设计细节
- **数据监控**：截取股市、天气、数据面板的特定数字区域
- **书签替代**：用视觉方式记住页面中的某个位置

### 设计原则
- **极简**：只有必要的功能
- **快速**：3 步完成捕获
- **本地**：所有数据存在本地，不上传任何内容

---

## 2. 技术架构

### 2.1 整体架构

```
┌─────────────────────────────────────────────────────────────────────┐
│                        Chrome Extension (MV3)                        │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│   ┌─────────────┐     ┌─────────────┐     ┌─────────────────────┐  │
│   │   Side     │     │  Selection  │     │    Storage          │  │
│   │   Panel    │ ←→  │   Overlay   │ ←→  │    (chrome.storage)│  │
│   │   (看板)    │     │   (选区)    │     │                    │  │
│   └─────────────┘     └─────────────┘     └─────────────────────┘  │
│          │                   │                                      │
│          │                   │                                      │
│          ▼                   ▼                                      │
│   ┌─────────────────────────────────────────────────────────────┐  │
│   │                    Background Script                        │  │
│   │   - Tab 监控                                                   │  │
│   │   - 截图捕获 (captureVisibleTab)                            │  │
│   │   - 消息中转                                                 │  │
│   └─────────────────────────────────────────────────────────────┘  │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

### 2.2 文件结构

```
tab-snap/
├── manifest.json           # 扩展配置
├── popup.html            # 临时弹窗（引导用户打开 Side Panel）
├── popup.js
├── sidepanel/
│   ├── sidepanel.html    # Side Panel 看板界面
│   ├── sidepanel.css
│   └── sidepanel.js     # 看板逻辑
├── content/
│   └── selection.js      # Content Script - 选区叠加层
├── background.js         # Background Script
├── shared/
│   ├── storage.js        # 存储抽象层
│   └── utils.js          # 工具函数
├── assets/
│   └── icon.png         # 扩展图标
└── README.md
```

### 2.3 Manifest V3 配置

```json
{
  "manifest_version": 3,
  "name": "TabSnap",
  "version": "1.0.0",
  "description": "截取页面任意区域，统一管理",
  "permissions": [
    "activeTab",
    "storage",
    "sidePanel"
  ],
  "host_permissions": ["<all_urls>"],
  "action": {
    "default_popup": "popup.html",
    "default_icon": "assets/icon.png"
  },
  "side_panel": {
    "default_path": "sidepanel/sidepanel.html"
  },
  "background": {
    "service_worker": "background.js"
  },
  "content_scripts": [
    {
      "matches": ["<all_urls>"],
      "js": ["content/selection.js"],
      "run_at": "document_idle"
    }
  ],
  "icons": {
    "48": "assets/icon.png"
  }
}
```

---

## 3. 功能模块

### 3.1 捕获流程

```
用户点击扩展图标
        ↓
打开 Side Panel（看板）
        ↓
用户点击 "捕获" 按钮
        ↓
Background 截取当前 Tab
        ↓
在 Tab 页面注入 Selection Overlay
        ↓
用户框选区域
        ↓
裁剪并保存到 Storage
        ↓
更新 Side Panel 看板
```

### 3.2 模块详细设计

#### 3.2.1 Background Script

**职责：**
- 响应 Side Panel 的截图请求
- 截取可见 Tab
- 管理 Tab 激活状态

**核心代码：**

```javascript
// background.js

// 截取指定 Tab 的可见区域
async function captureTab(tabId) {
  try {
    const imageDataUrl = await chrome.tabs.captureVisibleTab(tabId, {
      format: 'png'
    });
    return imageDataUrl;
  } catch (error) {
    console.error('截图失败:', error);
    return null;
  }
}

// 监听来自 Side Panel 或 Popup 的消息
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'captureTab') {
    chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
      if (tabs[0]) {
        const imageData = await captureTab(tabs[0].id);
        sendResponse({
          success: !!imageData,
          imageData,
          tabInfo: {
            id: tabs[0].id,
            url: tabs[0].url,
            title: tabs[0].title
          }
        });
      }
    });
    return true; // 异步响应
  }
});
```

#### 3.2.2 Selection Overlay (Content Script)

**职责：**
- 在页面上显示透明覆盖层
- 允许用户拖拽选择矩形区域
- 裁剪选区并发送给 Background

**交互流程：**

```
用户点击 "选择区域" 按钮
        ↓
Selection Overlay 注入到页面
        ↓
用户鼠标按下 + 拖拽 → 绘制矩形选框
        ↓
用户松开鼠标
        ↓
根据选框坐标 + 全屏截图裁剪
        ↓
返回 Base64 图像数据
```

**核心代码：**

```javascript
// content/selection.js

let isSelecting = false;
let startX, startY, endX, endY;
let overlay, selectionBox;

// 创建覆盖层
function createOverlay() {
  overlay = document.createElement('div');
  overlay.id = 'tabsnap-overlay';
  overlay.style.cssText = `
    position: fixed;
    top: 0; left: 0; right: 0; bottom: 0;
    background: rgba(0, 0, 0, 0.3);
    cursor: crosshair;
    z-index: 2147483647;
  `;
  
  selectionBox = document.createElement('div');
  selectionBox.id = 'tabsnap-selection';
  selectionBox.style.cssText = `
    position: absolute;
    border: 2px dashed #00ff00;
    background: transparent;
    pointer-events: none;
  `;
  
  overlay.appendChild(selectionBox);
  document.body.appendChild(overlay);
  
  // 事件监听
  overlay.addEventListener('mousedown', onMouseDown);
  overlay.addEventListener('mousemove', onMouseMove);
  overlay.addEventListener('mouseup', onMouseUp);
  overlay.addEventListener('keydown', (e) => e.key === 'Escape' && removeOverlay());
}

// 鼠标事件处理
function onMouseDown(e) {
  isSelecting = true;
  startX = e.clientX;
  startY = e.clientY;
  selectionBox.style.left = startX + 'px';
  selectionBox.style.top = startY + 'px';
}

function onMouseMove(e) {
  if (!isSelecting) return;
  endX = e.clientX;
  endY = e.clientY;
  
  const left = Math.min(startX, endX);
  const top = Math.min(startY, endY);
  const width = Math.abs(endX - startX);
  const height = Math.abs(endY - startY);
  
  selectionBox.style.left = left + 'px';
  selectionBox.style.top = top + 'px';
  selectionBox.style.width = width + 'px';
  selectionBox.style.height = height + 'px';
}

function onMouseUp(e) {
  isSelecting = false;
  endX = e.clientX;
  endY = e.clientY;
  
  // 发送选区信息给 Background
  const region = {
    x: Math.min(startX, endX),
    y: Math.min(startY, endY),
    width: Math.abs(endX - startX),
    height: Math.abs(endY - startY)
  };
  
  // 确保选区有实际大小
  if (region.width > 10 && region.height > 10) {
    chrome.runtime.sendMessage({
      action: 'regionSelected',
      region
    });
  }
  
  removeOverlay();
}

function removeOverlay() {
  overlay?.remove();
  overlay = null;
  selectionBox = null;
}

// 监听 Background 的指令
chrome.runtime.onMessage.addListener((message) => {
  if (message.action === 'startSelection') {
    createOverlay();
  }
});
```

#### 3.2.3 Side Panel (看板界面)

**职责：**
- 显示所有捕获的区域列表
- 支持预览、删除、重命名
- 显示来源 Tab 信息
- 刷新/同步最新捕获

**布局设计：**

```
┌─────────────────────────────────────────────────┐
│  TabSnap                              [刷新]     │
├─────────────────────────────────────────────────┤
│  ┌─────────┐  ┌─────────┐  ┌─────────┐        │
│  │  截图1  │  │  截图2  │  │  截图3  │        │
│  │         │  │         │  │         │        │
│  │  预览图  │  │  预览图  │  │  预览图  │        │
│  │         │  │         │  │         │        │
│  └─────────┘  └─────────┘  └─────────┘        │
│  来源: Tab1    来源: Tab2    来源: Tab3         │
│  2分钟前       5分钟前       1小时前              │
├─────────────────────────────────────────────────┤
│  [捕获当前 Tab]                                  │
└─────────────────────────────────────────────────┘
```

**核心代码：**

```javascript
// sidepanel/sidepanel.js

class CaptureBoard {
  constructor() {
    this.captures = [];
    this.init();
  }
  
  async init() {
    await this.loadCaptures();
    this.render();
    this.bindEvents();
  }
  
  async loadCaptures() {
    const result = await chrome.storage.local.get('captures');
    this.captures = result.captures || [];
  }
  
  async saveCaptures() {
    await chrome.storage.local.set({ captures: this.captures });
  }
  
  render() {
    const container = document.getElementById('captures-list');
    container.innerHTML = this.captures.map(capture => `
      <div class="capture-item" data-id="${capture.id}">
        <img src="${capture.imageData}" alt="捕获区域" />
        <div class="capture-info">
          <div class="capture-title">${escapeHtml(capture.title || '未命名')}</div>
          <div class="capture-source">${escapeHtml(capture.tabTitle || '')}</div>
          <div class="capture-time">${formatTime(capture.timestamp)}</div>
        </div>
        <button class="delete-btn" data-id="${capture.id}">×</button>
      </div>
    `).join('');
  }
  
  bindEvents() {
    // 捕获按钮
    document.getElementById('capture-btn').addEventListener('click', () => this.startCapture());
    
    // 删除按钮
    document.getElementById('captures-list').addEventListener('click', (e) => {
      if (e.target.classList.contains('delete-btn')) {
        this.deleteCapture(e.target.dataset.id);
      }
    });
  }
  
  async startCapture() {
    // 1. 通知 Background 截图
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    
    // 2. 发送截图请求
    const response = await chrome.runtime.sendMessage({
      action: 'captureTab',
      tabId: tab.id
    });
    
    if (!response.success) {
      alert('截图失败，请重试');
      return;
    }
    
    // 3. 通知 Content Script 开始选区
    chrome.tabs.sendMessage(tab.id, { action: 'startSelection' });
    
    // 4. 等待选区结果（通过 Background 中转）
    // 这部分需要额外的消息传递逻辑
  }
  
  addCapture(capture) {
    this.captures.unshift(capture);
    this.saveCaptures();
    this.render();
  }
  
  async deleteCapture(id) {
    this.captures = this.captures.filter(c => c.id !== id);
    await this.saveCaptures();
    this.render();
  }
}

// 初始化
document.addEventListener('DOMContentLoaded', () => {
  new CaptureBoard();
});
```

#### 3.2.4 存储模块

```javascript
// shared/storage.js

const STORAGE_KEY = 'tabsnap_captures';

export async function getCaptures() {
  const result = await chrome.storage.local.get(STORAGE_KEY);
  return result[STORAGE_KEY] || [];
}

export async function saveCapture(capture) {
  const captures = await getCaptures();
  captures.unshift({
    id: generateId(),
    timestamp: Date.now(),
    ...capture
  });
  await chrome.storage.local.set({ [STORAGE_KEY]: captures });
  return captures[0];
}

export async function deleteCapture(id) {
  const captures = await getCaptures();
  const filtered = captures.filter(c => c.id !== id);
  await chrome.storage.local.set({ [STORAGE_KEY]: filtered });
}

export async function clearAllCaptures() {
  await chrome.storage.local.remove(STORAGE_KEY);
}

function generateId() {
  return 'capture_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
}
```

---

## 4. 用户交互流程

### 4.1 首次使用

```
1. 安装扩展
        ↓
2. Chrome 工具栏出现 TabSnap 图标
        ↓
3. 点击图标 → 打开 Side Panel
        ↓
4. Side Panel 显示空看板 + "捕获当前 Tab" 按钮
        ↓
5. 用户点击按钮 → 开始捕获流程
```

### 4.2 捕获流程

```
用户点击 "捕获当前 Tab"
        ↓
屏幕闪一下（截图完成）
        ↓
页面变暗，显示十字光标
        ↓
用户拖拽框选想截取的区域
        ↓
选区确定 → 截图自动保存
        ↓
Side Panel 更新，显示新截图卡片
```

### 4.3 看板操作

| 操作 | 方式 |
|------|------|
| 预览大图 | 点击卡片放大 |
| 删除 | 点击卡片上的 × 按钮 |
| 复制图像 | 右键 → 复制图像 |
| 查看来源 | 显示来源 Tab 标题和 URL |
| 刷新列表 | 点击刷新按钮 |

---

## 5. 数据模型

### 5.1 Capture 对象

```typescript
interface Capture {
  id: string;                    // 唯一 ID
  timestamp: number;             // 捕获时间戳
  
  // 来源信息
  tabId: number;                // Chrome Tab ID
  tabUrl: string;                // Tab URL
  tabTitle: string;             // Tab 标题
  
  // 图像数据
  imageData: string;             // Base64 PNG 数据
  region: {
    x: number;                  // 选区左上角 X
    y: number;                  // 选区左上角 Y
    width: number;               // 选区宽度
    height: number;              // 选区高度
  };
  
  // 元数据
  title?: string;               // 用户自定义标题
  tags?: string[];              // 标签（未来功能）
}
```

### 5.2 Storage 结构

```javascript
{
  captures: [Capture, Capture, ...],
  settings: {
    gridColumns: 3,              // 看板列数
    autoDeleteOld: false,       // 自动删除旧截图
    maxCaptures: 100            // 最大保存数量
  }
}
```

---

## 6. 边界情况处理

### 6.1 截图限制

- `captureVisibleTab` 需要 Tab 至少可见
- 跨域 iframe 内容可能无法捕获（Chrome 安全限制）
- 扩展页面本身无法捕获自己

### 6.2 选区异常

| 情况 | 处理 |
|------|------|
| 选区太小（< 10px） | 忽略，不保存 |
| 用户按 Escape | 取消选区，关闭覆盖层 |
| 选区超出页面 | 自动裁剪到页面边界 |

### 6.3 存储限制

- `chrome.storage.local` 限额：约 10MB
- Base64 图像数据较大，需要在保存前压缩
- 建议限制最大截图数量（如 100 张）

**图像压缩方案：**
```javascript
// 将 PNG 转为 JPEG 并压缩
function compressImage(base64, quality = 0.8) {
  const img = new Image();
  img.src = base64;
  
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);
  
  return canvas.toDataURL('image/jpeg', quality);
}
```

---

## 7. 未来扩展功能

| 功能 | 描述 | 优先级 |
|------|------|--------|
| 定时监控 | 定期自动截图指定区域 | P1 |
| 标签分类 | 给截图打标签分类管理 | P2 |
| 云同步 | 同步到 Google Drive / Dropbox | P3 |
| 标注功能 | 在截图上画框、写字 | P3 |
| 全局快捷键 | 一键截图当前页面 | P2 |
| 导出为 PDF | 将多个截图导出为报告 | P3 |

---

## 8. 安装与使用

### 8.1 开发模式安装

```bash
# 1. 克隆代码
git clone <repo-url> tab-snap
cd tab-snap

# 2. 打开 Chrome，访问 chrome://extensions/
#    - 开启 "开发者模式"
#    - 点击 "加载已解压的扩展程序"
#    - 选择 tab-snap 目录

# 3. 在扩展页面找到 TabSnap，点击 "详情"
#    - 开启 "允许 Side Panel"
```

### 8.2 使用流程

```
1. 打开想截图的网页
2. 点击工具栏的 TabSnap 图标
3. 在 Side Panel 中点击 "捕获当前 Tab"
4. 页面出现选区覆盖层，拖拽框选区域
5. 选区自动保存到看板
```

---

## 9. 技术总结

| 项目 | 选择 |
|------|------|
| 扩展类型 | Manifest V3 |
| 界面 | Side Panel（112+）|
| 截图 | `chrome.tabs.captureVisibleTab` |
| 选区 | Content Script + Overlay |
| 存储 | `chrome.storage.local` |
| 图标 | 内置 PNG |

**关键优势：**
- 不需要服务器，纯本地运行
- 不需要任何 API Key
- 数据完全私有，不上传任何内容
- 代码简单，易于维护和修改
