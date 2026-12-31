import { Xash3D } from "xash3d-fwgs";
import {
  clearCachedZip,
  extractPickedFiles,
  fetchZipWithProgress,
  loadCachedZip,
  mountAssetsToFS,
  probeUrlExists,
  saveCachedZip,
  type AssetSource,
  type EmscriptenFS,
} from "./assets";
import { CloudflareRelayNet, type RoomSnapshot } from "./relayNet";

const DEFAULT_RELAY = "wss://cs16-relay.joexiaoshenjing.workers.dev/ws";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const relayBadge = $<HTMLSpanElement>("relay-badge");
const pingBadge = $<HTMLSpanElement>("ping-badge");
const assetBadge = $<HTMLSpanElement>("asset-badge");
const roomPlayersBadge = $<HTMLSpanElement>("room-players-badge");
const roomPlayersList = $<HTMLUListElement>("room-players-list");

const dropZone = $<HTMLDivElement>("drop-zone");
const inputZip = $<HTMLInputElement>("input-zip");
const inputDir = $<HTMLInputElement>("input-dir");
const inputAssetsUrl = $<HTMLInputElement>("input-assets-url");
const btnLoadUrl = $<HTMLButtonElement>("btn-load-url");
const btnClearCache = $<HTMLButtonElement>("btn-clear-cache");
const progressWrap = $<HTMLDivElement>("asset-progress-wrap");
const progressBar = $<HTMLDivElement>("asset-progress-bar");
const progressText = $<HTMLDivElement>("asset-progress-text");

const inputName = $<HTMLInputElement>("input-name");
const inputRoom = $<HTMLInputElement>("input-room");
const selectMap = $<HTMLSelectElement>("select-map");
const selectRenderer = $<HTMLSelectElement>("select-renderer");
const inputRelay = $<HTMLInputElement>("input-relay");

const btnHost = $<HTMLButtonElement>("btn-host");
const btnJoin = $<HTMLButtonElement>("btn-join");
const btnSolo = $<HTMLButtonElement>("btn-solo");
const btnRefreshRoom = $<HTMLButtonElement>("btn-refresh-room");
const btnCopyInvite = $<HTMLButtonElement>("btn-copy-invite");

const lobby = $<HTMLElement>("lobby");
const stage = $<HTMLElement>("stage");
const stageMode = $<HTMLSpanElement>("stage-mode");
const stageIp = $<HTMLSpanElement>("stage-ip");
const stagePing = $<HTMLSpanElement>("stage-ping");
const canvas = $<HTMLCanvasElement>("canvas");
const loadingOverlay = $<HTMLDivElement>("loading-overlay");
const loadingText = $<HTMLDivElement>("loading-text");
const consoleForm = $<HTMLFormElement>("console-form");
const consoleInput = $<HTMLInputElement>("console-input");
const btnStageInvite = $<HTMLButtonElement>("btn-stage-invite");
const btnToggleLog = $<HTMLButtonElement>("btn-toggle-log");
const btnFullscreen = $<HTMLButtonElement>("btn-fullscreen");
const btnQuit = $<HTMLButtonElement>("btn-quit");

const logPanel = $<HTMLElement>("log-panel");
const logOutput = $<HTMLPreElement>("log-output");
const btnClearLog = $<HTMLButtonElement>("btn-clear-log");

let assetSource: AssetSource | null = null;
let engine: Xash3D | null = null;
let relay: CloudflareRelayNet | null = null;
let isLaunching = false;

function log(line: string): void {
  const ts = new Date().toLocaleTimeString("zh-CN", { hour12: false });
  logOutput.textContent += `[${ts}] ${line}\n`;
  if (logOutput.textContent.length > 40000) {
    logOutput.textContent = logOutput.textContent.slice(-30000);
  }
  logOutput.scrollTop = logOutput.scrollHeight;
}

function setProgress(ratio: number, text: string): void {
  progressWrap.hidden = false;
  progressBar.style.width = `${Math.max(0, Math.min(100, ratio * 100)).toFixed(1)}%`;
  progressText.textContent = text;
}

function setAssetReady(source: AssetSource, cached: boolean): void {
  assetSource = source;
  const mb = (source.sizeBytes / 1048576).toFixed(1);
  assetBadge.textContent = `已就绪 (${mb} MB${cached ? " · 缓存" : ""})`;
  assetBadge.className = "pill pill-ok";
  btnHost.disabled = false;
  btnJoin.disabled = false;
  btnSolo.disabled = false;
  btnClearCache.hidden = !cached;
  setProgress(1, `资源已准备就绪: ${source.label} (${mb} MB)`);
  log(`资源就绪: ${source.label} (${mb} MB)`);
}

function sanitizeRoom(val: string): string {
  const clean = val.trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32).toLowerCase();
  return clean || "dust2";
}

function getRelayHttpBase(): string {
  const ws = (inputRelay.value.trim() || DEFAULT_RELAY);
  return ws
    .replace(/^wss:\/\//i, "https://")
    .replace(/^ws:\/\//i, "http://")
    .replace(/\/ws\/?$/i, "");
}

function updateRoomUI(snap: RoomSnapshot): void {
  roomPlayersBadge.textContent = `${snap.playerCount} 人在线`;
  roomPlayersBadge.className = snap.playerCount > 0 ? "pill pill-accent" : "pill pill-muted";
  roomPlayersList.innerHTML = "";
  if (snap.players.length === 0) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = `房间 ${snap.room} 暂无玩家，可点击“创建联机房间”开房`;
    roomPlayersList.appendChild(li);
    return;
  }
  for (const p of snap.players) {
    const li = document.createElement("li");
    const left = document.createElement("span");
    left.textContent = `${p.isHost ? "👑 " : ""}${p.name}`;
    const right = document.createElement("span");
    right.style.color = "var(--muted)";
    right.textContent = p.ip;
    li.append(left, right);
    roomPlayersList.appendChild(li);
  }
}

async function refreshRoomInfo(): Promise<RoomSnapshot | null> {
  const room = sanitizeRoom(inputRoom.value);
  inputRoom.value = room;
  const base = getRelayHttpBase();
  try {
    const res = await fetch(`${base}/room/${room}/info`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const snap = (await res.json()) as RoomSnapshot;
    updateRoomUI(snap);
    relayBadge.textContent = "中继在线";
    relayBadge.className = "pill pill-ok";
    return snap;
  } catch (err) {
    relayBadge.textContent = "中继不可达";
    relayBadge.className = "pill pill-warn";
    log(`查询房间失败: ${String(err)}`);
    return null;
  }
}

function copyInviteLink(): void {
  const url = new URL(window.location.href);
  url.searchParams.set("room", sanitizeRoom(inputRoom.value));
  const text = url.toString();
  navigator.clipboard?.writeText(text).then(
    () => {
      log(`已复制邀请链接: ${text}`);
      const orig = btnCopyInvite.textContent;
      btnCopyInvite.textContent = "已复制!";
      setTimeout(() => (btnCopyInvite.textContent = orig), 1500);
    },
    () => {
      prompt("复制以下联机链接发给好友:", text);
    },
  );
}

async function handleZipFile(file: File): Promise<void> {
  try {
    setProgress(0.1, `正在读取 ${file.name}...`);
    const buf = await file.arrayBuffer();
    setAssetReady(
      { kind: "zip", label: file.name, sizeBytes: buf.byteLength, zipData: buf },
      false,
    );
    // Cache in background so a 270MB IndexedDB write never blocks playability
    void saveCachedZip(buf).then(() => {
      btnClearCache.hidden = false;
      log("资源已后台缓存到浏览器 IndexedDB");
    });
  } catch (err) {
    log(`读取 zip 失败: ${String(err)}`);
    setProgress(0, `读取失败: ${String(err)}`);
  }
}

async function handleZipFromUrl(url: string): Promise<void> {
  try {
    log(`开始下载资源: ${url}`);
    const buf = await fetchZipWithProgress(url, setProgress);
    setAssetReady(
      { kind: "zip", label: url, sizeBytes: buf.byteLength, zipData: buf },
      false,
    );
    void saveCachedZip(buf).then(() => {
      btnClearCache.hidden = false;
      log("资源已后台缓存到浏览器 IndexedDB");
    });
  } catch (err) {
    log(`下载资源失败: ${String(err)}`);
    setProgress(0, `下载失败: ${String(err)}`);
  }
}

async function fetchBinary(url: string): Promise<Uint8Array> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${url}`);
  return new Uint8Array(await res.arrayBuffer());
}

function safeEscape(s: string): string {
  return s.replace(/["\\;\r\n]/g, "").trim() || "Player";
}

async function startGame(mode: "host" | "join" | "solo"): Promise<void> {
  if (!assetSource || isLaunching) return;
  isLaunching = true;

  const nick = safeEscape(inputName.value || "Player");
  localStorage.setItem("cs16_name", nick);
  const room = sanitizeRoom(inputRoom.value);
  inputRoom.value = room;
  const map = selectMap.value;
  const renderer = selectRenderer.value as "gles3compat" | "soft";
  const relayUrl = inputRelay.value.trim() || DEFAULT_RELAY;

  lobby.hidden = true;
  stage.hidden = false;
  loadingOverlay.hidden = false;
  loadingText.textContent = mode === "solo" ? "正在初始化本地引擎..." : "正在连接 Cloudflare 联机房间...";
  stageMode.textContent =
    mode === "host" ? `房主 · ${room} · ${map}` : mode === "join" ? `联机 · ${room}` : `单人 · ${map}`;

  let targetHostIp = "10.0.0.1";

  try {
    relay = new CloudflareRelayNet({
      onOpen: () => {
        relayBadge.textContent = "已连接中继";
        relayBadge.className = "pill pill-ok";
      },
      onClose: (reason) => {
        relayBadge.textContent = "中继已断开";
        relayBadge.className = "pill pill-muted";
        log(`[Relay] 连接关闭: ${reason}`);
      },
      onError: (err) => {
        log(`[Relay] 错误: ${err}`);
      },
      onPing: (rtt) => {
        pingBadge.textContent = `${rtt} ms`;
        stagePing.textContent = `${rtt} ms`;
      },
      onRoomUpdate: (snap) => {
        updateRoomUI(snap);
      },
      onLog: (m) => log(m),
    });

    if (mode !== "solo") {
      const welcome = await relay.connectRelay({
        wsBaseUrl: relayUrl,
        room,
        name: nick,
        role: mode === "host" ? "host" : "client",
        map,
      });
      stageIp.textContent = welcome.ipKey;
      targetHostIp = welcome.hostIp || "10.0.0.1";
      log(`[Relay] 我的虚拟 IP: ${welcome.ipKey} | 身份: ${welcome.isHost ? "房主" : "成员"} | 房主 IP: ${targetHostIp}`);
      if (mode === "host" && !welcome.isHost) {
        log(`[Relay] 提示: 房间已有房主 (${targetHostIp})，已自动切换为加入模式`);
        mode = "join";
        stageMode.textContent = `联机 · ${room}`;
      }
    } else {
      stageIp.textContent = "LOCAL";
      stagePing.textContent = "0 ms";
    }

    loadingText.textContent = "正在加载 Xash3D FWGS WebAssembly 引擎...";
    const baseArgs = ["-windowed", "-game", "cstrike", "+_vgui_menus", "0"];
    engine = new Xash3D({
      canvas,
      renderer,
      arguments: baseArgs,
      filesMap: {
        "dlls/cs_emscripten_wasm32.wasm": "./engine/cstrike/dlls/cs_emscripten_wasm32.wasm",
        "/rodir/filesystem_stdio.wasm": "./engine/filesystem_stdio.wasm",
      },
      dynamicLibraries: ["dlls/cs_emscripten_wasm32.wasm", "/rodir/filesystem_stdio.wasm"],
      libraries: {
        xash: "./engine/xash.wasm",
        filesystem: "./engine/filesystem_stdio.wasm",
        render: {
          gles3compat: "./engine/libref_webgl2.wasm",
          soft: "./engine/libref_soft.wasm",
        },
        menu: "./engine/cstrike/cl_dlls/menu_emscripten_wasm32.wasm",
        client: "./engine/cstrike/cl_dlls/client_emscripten_wasm32.wasm",
        server: "./engine/cstrike/dlls/cs_emscripten_wasm32.wasm",
      },
      module: {
        print: (msg: string) => log(`[Xash] ${msg}`),
        printErr: (msg: string) => log(`[Xash ERR] ${msg}`),
      },
    });

    if (mode !== "solo") {
      engine.net = relay;
    }

    await engine.init();

    const fs = engine.em?.FS as unknown as EmscriptenFS & {
      chdir(p: string): void;
      mkdir(p: string): void;
    };
    if (!fs) throw new Error("Emscripten FS 未初始化");

    const gameRoot = "/rodir";
    try {
      fs.mkdir(gameRoot);
    } catch {
      // already exists
    }

    await mountAssetsToFS(fs, gameRoot, assetSource, (ratio, text) => {
      loadingText.textContent = `${text} (${Math.round(ratio * 100)}%)`;
    });

    // Ensure engine extras.pk3 are present for UI/menu fonts & sprites
    loadingText.textContent = "正在挂载引擎附加包...";
    try {
      const valveExtras = await fetchBinary("./engine/valve/extras.pk3");
      fs.writeFile(`${gameRoot}/valve/extras.pk3`, valveExtras);
    } catch (e) {
      log(`valve/extras.pk3 挂载跳过: ${String(e)}`);
    }
    try {
      const csExtras = await fetchBinary("./engine/cstrike/extras.pk3");
      fs.writeFile(`${gameRoot}/cstrike/extras.pk3`, csExtras);
    } catch (e) {
      log(`cstrike/extras.pk3 挂载跳过: ${String(e)}`);
    }

    fs.chdir(gameRoot);
    loadingOverlay.hidden = true;
    engine.main();
    canvas.focus();

    // Wait for engine config execution before issuing map/connect commands
    const eng = engine;
    const readyPromise = Promise.race([
      eng.waitLog("execing config.cfg", undefined, 15000).catch(() => ""),
      new Promise<string>((r) => setTimeout(() => r(""), 4000)),
    ]);
    void readyPromise.then(() => {
      setTimeout(() => {
        if (engine !== eng) return;
        eng.Cmd_ExecuteString(`name "${nick}"`);
        if (mode === "host") {
          eng.Cmd_ExecuteString("sv_lan 1");
          eng.Cmd_ExecuteString("maxplayers 16");
          eng.Cmd_ExecuteString(`map ${map}`);
          log(`房主建房指令已发送: map ${map} (等待好友通过 ${targetHostIp}:27015 加入)`);
        } else if (mode === "join") {
          eng.Cmd_ExecuteString(`connect ${targetHostIp}:27015`);
          log(`正在连接房主: connect ${targetHostIp}:27015`);
        } else {
          eng.Cmd_ExecuteString("maxplayers 16");
          eng.Cmd_ExecuteString(`map ${map}`);
          log(`单人游戏已启动: map ${map}`);
        }
      }, 300);
    });
  } catch (err) {
    loadingOverlay.hidden = true;
    log(`启动失败: ${String(err)}`);
    alert(`启动失败:\n${String(err)}`);
    quitGame();
  } finally {
    isLaunching = false;
  }
}

function quitGame(): void {
  try {
    engine?.quit();
  } catch {
    // ignore
  }
  engine = null;
  relay?.disconnect();
  relay = null;
  stage.hidden = true;
  lobby.hidden = false;
  loadingOverlay.hidden = true;
}

// Wire events
dropZone.addEventListener("dragover", (e) => {
  e.preventDefault();
  dropZone.classList.add("dragover");
});
dropZone.addEventListener("dragleave", () => dropZone.classList.remove("dragover"));
dropZone.addEventListener("drop", (e) => {
  e.preventDefault();
  dropZone.classList.remove("dragover");
  const file = e.dataTransfer?.files?.[0];
  if (file) void handleZipFile(file);
});

inputZip.addEventListener("change", () => {
  const file = inputZip.files?.[0];
  if (file) void handleZipFile(file);
});

inputDir.addEventListener("change", () => {
  if (!inputDir.files || inputDir.files.length === 0) return;
  const files = extractPickedFiles(inputDir.files);
  if (files.length === 0) {
    alert("未在所选目录中找到 valve/ 或 cstrike/ 文件！");
    return;
  }
  const sizeBytes = files.reduce((acc, f) => acc + f.file.size, 0);
  setAssetReady({ kind: "files", label: `本地目录 (${files.length} 文件)`, sizeBytes, files }, false);
});

btnLoadUrl.addEventListener("click", () => {
  const u = inputAssetsUrl.value.trim();
  if (u) void handleZipFromUrl(u);
});

btnClearCache.addEventListener("click", async () => {
  await clearCachedZip();
  assetSource = null;
  assetBadge.textContent = "未加载";
  assetBadge.className = "pill pill-warn";
  btnHost.disabled = true;
  btnJoin.disabled = true;
  btnSolo.disabled = true;
  btnClearCache.hidden = true;
  progressWrap.hidden = true;
  log("已清除浏览器本地资源缓存");
});

btnHost.addEventListener("click", () => void startGame("host"));
btnJoin.addEventListener("click", () => void startGame("join"));
btnSolo.addEventListener("click", () => void startGame("solo"));
btnRefreshRoom.addEventListener("click", () => void refreshRoomInfo());
btnCopyInvite.addEventListener("click", copyInviteLink);
btnStageInvite.addEventListener("click", copyInviteLink);

btnToggleLog.addEventListener("click", () => {
  logPanel.hidden = !logPanel.hidden;
});
btnClearLog.addEventListener("click", () => {
  logOutput.textContent = "";
});
btnFullscreen.addEventListener("click", () => {
  const wrap = document.querySelector(".canvas-wrap") as HTMLElement | null;
  if (wrap?.requestFullscreen) {
    void wrap.requestFullscreen();
  }
});
btnQuit.addEventListener("click", quitGame);

consoleForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const cmd = consoleInput.value.trim();
  if (!cmd || !engine) return;
  engine.Cmd_ExecuteString(cmd);
  log(`> ${cmd}`);
  consoleInput.value = "";
});

// Init from URL params & cache
async function bootstrap(): Promise<void> {
  const params = new URLSearchParams(window.location.search);
  const urlRoom = params.get("room");
  const urlAssets = params.get("assets");
  const urlRelay = params.get("relay");

  inputName.value = localStorage.getItem("cs16_name") || `Player${Math.floor(100 + Math.random() * 899)}`;
  inputRoom.value = sanitizeRoom(urlRoom || "dust2");
  if (urlRelay) inputRelay.value = urlRelay;

  // Check Cloudflare relay health
  void refreshRoomInfo();

  // Priority 1: ?assets= URL
  if (urlAssets) {
    inputAssetsUrl.value = urlAssets;
    void handleZipFromUrl(urlAssets);
    return;
  }

  // Priority 2: IndexedDB cache
  const cached = await loadCachedZip();
  if (cached && cached.byteLength > 1024 * 1024) {
    setAssetReady(
      { kind: "zip", label: "IndexedDB 缓存 valve.zip", sizeBytes: cached.byteLength, zipData: cached },
      true,
    );
    return;
  }

  // Priority 3: local ./valve.zip (present in dev / self-hosted)
  if (await probeUrlExists("./valve.zip")) {
    log("检测到同级 ./valve.zip，正在自动加载...");
    void handleZipFromUrl("./valve.zip");
  }
}

void bootstrap();
