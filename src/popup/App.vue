<template>
  <div class="popup">
    <header class="popup-header">
      <h1>TabSnap</h1>
      <p class="subtitle">页面区域捕获工具</p>
    </header>
    
    <main class="popup-content">
      <button class="capture-btn" @click="openSidePanel">
        <span class="icon">📸</span>
        打开捕获面板
      </button>
      
      <div class="tips">
        <p><strong>使用方法：</strong></p>
        <ol>
          <li>点击右上角扩展图标</li>
          <li>点击「打开捕获面板」</li>
          <li>在面板中点击「捕获当前 Tab」</li>
          <li>拖拽选择区域即可</li>
        </ol>
      </div>
    </main>
  </div>
</template>

<script setup>
function openSidePanel() {
  chrome.runtime.sendMessage({ action: 'openSidePanel' })
  window.close()
}
</script>

<style>
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

body {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  width: 320px;
  background: #1a1a2e;
  color: #eee;
}

.popup {
  padding: 20px;
}

.popup-header {
  text-align: center;
  margin-bottom: 20px;
}

.popup-header h1 {
  font-size: 24px;
  color: #00d4aa;
  margin-bottom: 4px;
}

.subtitle {
  font-size: 12px;
  color: #888;
}

.capture-btn {
  width: 100%;
  padding: 14px 20px;
  background: linear-gradient(135deg, #00d4aa, #00b894);
  border: none;
  border-radius: 10px;
  color: #fff;
  font-size: 16px;
  font-weight: 600;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  transition: transform 0.2s, box-shadow 0.2s;
}

.capture-btn:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 20px rgba(0, 212, 170, 0.4);
}

.capture-btn .icon {
  font-size: 20px;
}

.tips {
  margin-top: 20px;
  padding: 16px;
  background: #16213e;
  border-radius: 10px;
  font-size: 13px;
  line-height: 1.6;
}

.tips p {
  margin-bottom: 8px;
  color: #00d4aa;
}

.tips ol {
  padding-left: 20px;
  color: #aaa;
}

.tips li {
  margin-bottom: 4px;
}
</style>
