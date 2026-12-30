# Counter-Strike 1.6 Web (GitHub Pages + Cloudflare)

基于 **Xash3D FWGS WebAssembly** 与 **Cloudflare Workers + Durable Objects** 的网页版 CS 1.6 联机方案。

- **前端访问地址**：GitHub Pages 静态托管（无后端服务器依赖）
- **联机中继地址**：`wss://cs16-relay.joexiaoshenjing.workers.dev/ws`（Cloudflare Durable Objects SQLite + WebSocket Hibernation API）
- **游戏资源**：仓库不包含受版权保护的 `valve/` 和 `cstrike/` 资源；首次游玩时在网页中选择或拖入本地的 `valve.zip`（会自动缓存到浏览器 IndexedDB），或通过 `?assets=https://...` 从你自己的对象存储（如 Cloudflare R2）加载。

## 联机步骤

1. 打开部署好的 GitHub Pages 网页。
2. 首次打开拖入本地 `valve.zip`（由安装包提取的 `valve/` 与 `cstrike/` 打包而成）。
3. 输入昵称与房间号（例如 `dust2`），选择地图后点击 **创建联机房间 (Host)**。
4. 点击 **复制邀请链接** 发给好友；好友打开同一链接、加载自己的 `valve.zip` 后点击 **加入联机房间 (Join)** 即可联机。

## 本地开发

```bash
# 网页端
cd web
npm install
npm run dev

# Cloudflare Relay（如需自行重新部署）
cd relay
npm install
npx wrangler deploy
```
