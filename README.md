# TabSnap - 页面区域捕获 Chrome 扩展

> 截取页面任意区域，统一管理

## 功能

- 📸 截取任意 Tab 页面的任意区域
- 🎯 拖拽选择，精确捕获
- 📋 统一看板管理多个捕获
- 💾 本地存储，不上传任何内容
- 🌐 支持所有网站

## 技术栈

- Vue 3
- Vite
- Manifest V3

## 开发

```bash
# 安装依赖
pnpm install

# 开发模式（监听文件变化）
pnpm dev

# 构建
pnpm build
```

## 安装

1. 构建完成后，打开 `dist` 目录
2. 打开 Chrome，访问 `chrome://extensions/`
3. 开启「开发者模式」
4. 点击「加载已解压的扩展程序」
5. 选择 `dist` 目录

## 使用

1. 安装扩展后，点击工具栏图标
2. 点击「打开捕获面板」
3. 在面板中点击「捕获当前 Tab」
4. 页面出现覆盖层，拖拽选择区域
5. 选区自动保存到面板

## 文件结构

```
tab-snap/
├── public/
│   └── manifest.json       # 扩展配置
├── src/
│   ├── background/          # 后台脚本
│   │   └── service-worker.js
│   ├── content/            # 内容脚本（选区覆盖层）
│   │   └── content.js
│   ├── popup/             # 弹窗
│   │   ├── App.vue
│   │   ├── main.js
│   │   └── index.html
│   └── sidepanel/          # 侧边栏面板
│       ├── App.vue
│       ├── main.js
│       └── index.html
├── vite.config.js
└── package.json
```

## 许可证

MIT
