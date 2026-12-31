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
import { applyI18n, getSavedLang, saveLang, t, type Lang } from "./i18n";
import {
  buildCrosshairCommands,
  loadCrosshairConfig,
  mountCrosshairEditor,
  renderCrosshairSvg,
  saveCrosshairConfig,
  type CrosshairConfig,
  type CrosshairEditorHandle,
} from "./crosshair";

const DEFAULT_RELAY = "wss://cs16-relay.joexiaoshenjing.workers.dev/ws";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const topbar = $<HTMLElement>("topbar");
const lobby = $<HTMLElement>("lobby");
const stage = $<HTMLElement>("stage");
const canvasWrap = document.querySelector(".canvas-wrap") as HTMLElement;
const canvas = $<HTMLCanvasElement>("canvas");

const selectLang = $<HTMLSelectElement>("select-lang");
const assetBadge = $<HTMLSpanElement>("asset-badge");
const relayBadge = $<HTMLSpanElement>("relay-badge");
const pingBadge = $<HTMLSpanElement>("ping-badge");

const assetBanner = $<HTMLDivElement>("asset-banner");
const bannerInputZip = $<HTMLInputElement>("banner-input-zip");
const bannerInputDir = $<HTMLInputElement>("banner-input-dir");
const dropZone = $<HTMLDivElement>("drop-zone");
const inputZip = $<HTMLInputElement>("input-zip");
const inputDir = $<HTMLInputElement>("input-dir");
const inputAssetsUrl = $<HTMLInputElement>("input-assets-url");
const btnLoadUrl = $<HTMLButtonElement>("btn-load-url");
const btnClearCache = $<HTMLButtonElement>("btn-clear-cache");
const progressWrap = $<HTMLDivElement>("asset-progress-wrap");
const progressBar = $<HTMLDivElement>("asset-progress-bar");
const progressText = $<HTMLDivElement>("asset-progress-text");

const selectedMapLabel = $<HTMLSpanElement>("selected-map-label");
const inputName = $<HTMLInputElement>("input-name");
const inputRoom = $<HTMLInputElement>("input-room");
const roomConfigGroup = $<HTMLDivElement>("room-config-group");
const botConfigGroup = $<HTMLDivElement>("bot-config-group");
const selectBotCount = $<HTMLSelectElement>("select-bot-count");
const selectBotDiff = $<HTMLSelectElement>("select-bot-diff");
const selectBuytime = $<HTMLSelectElement>("select-buytime");
const selectFreezetime = $<HTMLSelectElement>("select-freezetime");
const btnCopyInvite = $<HTMLButtonElement>("btn-copy-invite");
const btnGo = $<HTMLButtonElement>("btn-go");
const btnGoText = $<HTMLSpanElement>("btn-go-text");

const roomPlayersBadge = $<HTMLSpanElement>("room-players-badge");
const roomPlayersList = $<HTMLUListElement>("room-players-list");
const btnRefreshRoom = $<HTMLButtonElement>("btn-refresh-room");
const inputRelay = $<HTMLInputElement>("input-relay");

// Pre-game CS2 settings
const optFastswitch = $<HTMLInputElement>("opt-fastswitch");
const optNoAutoswitch = $<HTMLInputElement>("opt-no-autoswitch");
const optSens = $<HTMLInputElement>("opt-sens");
const optSensVal = $<HTMLElement>("opt-sens-val");
const optVol = $<HTMLInputElement>("opt-vol");
const optVolVal = $<HTMLElement>("opt-vol-val");
const selectRenderer = $<HTMLSelectElement>("select-renderer");
const optScale = $<HTMLSelectElement>("opt-scale");
const optRighthand = $<HTMLInputElement>("opt-righthand");
const optShowfps = $<HTMLInputElement>("opt-showfps");
const lobbyCrosshairRoot = $<HTMLDivElement>("lobby-crosshair-root");

// Stage & ESC menu
const cs2CrosshairOverlay = document.getElementById("cs2-crosshair-overlay") as unknown as SVGSVGElement;
const btnOpenMenu = $<HTMLButtonElement>("btn-open-menu");
const stageMode = $<HTMLSpanElement>("stage-mode");
const stageIp = $<HTMLSpanElement>("stage-ip");
const stagePing = $<HTMLSpanElement>("stage-ping");
const stageScale = $<HTMLSelectElement>("stage-scale");
const consoleForm = $<HTMLFormElement>("console-form");
const consoleInput = $<HTMLInputElement>("console-input");
const btnStageInvite = $<HTMLButtonElement>("btn-stage-invite");
const btnToggleLog = $<HTMLButtonElement>("btn-toggle-log");
const btnFullscreen = $<HTMLButtonElement>("btn-fullscreen");
const btnQuit = $<HTMLButtonElement>("btn-quit");

const escMenu = $<HTMLDivElement>("esc-menu");
const btnEscResume = $<HTMLButtonElement>("btn-esc-resume");
const btnEscReconnect = $<HTMLButtonElement>("btn-esc-reconnect");
const escMapSelect = $<HTMLSelectElement>("esc-map-select");
const btnEscMap = $<HTMLButtonElement>("btn-esc-map");
const escLang = $<HTMLSelectElement>("esc-lang");
const escName = $<HTMLInputElement>("esc-name");
const btnEscName = $<HTMLButtonElement>("btn-esc-name");
const escSens = $<HTMLInputElement>("esc-sens");
const escSensVal = $<HTMLElement>("esc-sens-val");
const escVol = $<HTMLInputElement>("esc-vol");
const escVolVal = $<HTMLElement>("esc-vol-val");
const escFastswitch = $<HTMLInputElement>("esc-fastswitch");
const escRighthand = $<HTMLInputElement>("esc-righthand");
const escShowfps = $<HTMLInputElement>("esc-showfps");
const escBuytime = $<HTMLSelectElement>("esc-buytime");
const escPaneMain = $<HTMLDivElement>("esc-pane-main");
const escPaneCrosshair = $<HTMLDivElement>("esc-pane-crosshair");
const escCrosshairRoot = $<HTMLDivElement>("esc-crosshair-root");
const btnEscInvite = $<HTMLButtonElement>("btn-esc-invite");
const btnEscFullscreen = $<HTMLButtonElement>("btn-esc-fullscreen");
const btnEscLog = $<HTMLButtonElement>("btn-esc-log");
const btnEscQuit = $<HTMLButtonElement>("btn-esc-quit");

const loadingOverlay = $<HTMLDivElement>("loading-overlay");
const loadingText = $<HTMLDivElement>("loading-text");
const logPanel = $<HTMLElement>("log-panel");
const logOutput = $<HTMLPreElement>("log-output");
const btnClearLog = $<HTMLButtonElement>("btn-clear-log");

type PlayMode = "solo" | "host" | "join";

let currentLang: Lang = getSavedLang();
let currentMode: PlayMode = "solo";
let selectedMap = "de_dust2";
let crosshairCfg: CrosshairConfig = loadCrosshairConfig();
let lobbyXhEditor: CrosshairEditorHandle | null = null;
let escXhEditor: CrosshairEditorHandle | null = null;
let assetSource: AssetSource | null = null;
let engine: Xash3D | null = null;
let relay: CloudflareRelayNet | null = null;
let isLaunching = false;
let hasRunEngine = false;
let currentHostIp = "10.0.0.1";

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

function updateCrosshairOverlayVisibility(): void {
  const show =
    crosshairCfg.mode === "cs2" &&
    !stage.hidden &&
    escMenu.hidden &&
    loadingOverlay.hidden;
  cs2CrosshairOverlay.toggleAttribute("hidden", !show);
  if (show) {
    renderCrosshairSvg(cs2CrosshairOverlay, crosshairCfg);
  }
}

function applyCrosshairToEngine(eng: Xash3D | null): void {
  if (eng) {
    for (const cmd of buildCrosshairCommands(crosshairCfg)) {
      eng.Cmd_ExecuteString(cmd);
    }
  }
  updateCrosshairOverlayVisibility();
}

function onCrosshairChange(next: CrosshairConfig): void {
  crosshairCfg = { ...next };
  saveCrosshairConfig(crosshairCfg);
  lobbyXhEditor?.sync(crosshairCfg, currentLang);
  escXhEditor?.sync(crosshairCfg, currentLang);
  applyCrosshairToEngine(engine);
}

function setLanguage(lang: Lang): void {
  currentLang = lang;
  saveLang(lang);
  selectLang.value = lang;
  escLang.value = lang;
  applyI18n(lang);
  updateModeUI();
  lobbyXhEditor?.sync(crosshairCfg, lang);
  escXhEditor?.sync(crosshairCfg, lang);
  if (assetSource) {
    const mb = (assetSource.sizeBytes / 1048576).toFixed(1);
    assetBadge.textContent = t(currentLang, "asset_ready_badge", { mb });
  }
}

function setAssetReady(source: AssetSource, cached: boolean): void {
  assetSource = source;
  const mb = (source.sizeBytes / 1048576).toFixed(1);
  assetBadge.textContent = t(currentLang, "asset_ready_badge", { mb });
  assetBadge.className = "pill pill-ok";
  assetBanner.hidden = true;
  progressWrap.hidden = true;
  btnGo.disabled = false;
  btnClearCache.hidden = !cached;
  log(`资源就绪: ${source.label} (${mb} MB)`);
}

function sanitizeRoom(val: string): string {
  const clean = val.trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32).toLowerCase();
  return clean || "dust2";
}

function safeEscape(s: string): string {
  return s.replace(/["\\;\r\n]/g, "").trim() || "Player";
}

function getRelayHttpBase(): string {
  const ws = inputRelay.value.trim() || DEFAULT_RELAY;
  return ws
    .replace(/^wss:\/\//i, "https://")
    .replace(/^ws:\/\//i, "http://")
    .replace(/\/ws\/?$/i, "");
}

function updateModeUI(): void {
  document.querySelectorAll<HTMLButtonElement>(".mode-pill").forEach((b) => {
    b.classList.toggle("active", b.dataset.mode === currentMode);
  });
  roomConfigGroup.hidden = currentMode === "solo";
  botConfigGroup.hidden = currentMode === "join";
  const key =
    currentMode === "host" ? "btn_go_host" : currentMode === "join" ? "btn_go_join" : "btn_go_solo";
  btnGoText.textContent = t(currentLang, key);
}

function updateRoomUI(snap: RoomSnapshot): void {
  roomPlayersBadge.textContent = `${snap.playerCount} 人在线`;
  roomPlayersBadge.className = snap.playerCount > 0 ? "pill pill-accent" : "pill pill-muted";
  roomPlayersList.innerHTML = "";
  if (snap.players.length === 0) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = `房间 ${snap.room} 暂无玩家`;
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
  try {
    const res = await fetch(`${getRelayHttpBase()}/room/${room}/info`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const snap = (await res.json()) as RoomSnapshot;
    updateRoomUI(snap);
    relayBadge.textContent = t(currentLang, "relay_online");
    relayBadge.className = "pill pill-ok";
    return snap;
  } catch (err) {
    relayBadge.textContent = t(currentLang, "relay_unreachable");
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
      btnCopyInvite.textContent = t(currentLang, "copied");
      setTimeout(() => (btnCopyInvite.textContent = orig), 1500);
    },
    () => {
      prompt("复制以下联机链接发给好友:", text);
    },
  );
}

async function handleZipFile(file: File): Promise<void> {
  try {
    setProgress(0.15, `正在读取 ${file.name}...`);
    const buf = await file.arrayBuffer();
    setAssetReady(
      { kind: "zip", label: file.name, sizeBytes: buf.byteLength, zipData: buf },
      false,
    );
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

function handlePickedDirectory(fileList: FileList | null): void {
  if (!fileList || fileList.length === 0) return;
  const files = extractPickedFiles(fileList);
  if (files.length === 0) {
    alert("未在所选目录中找到 valve/ 或 cstrike/ 文件！");
    return;
  }
  const sizeBytes = files.reduce((acc, f) => acc + f.file.size, 0);
  setAssetReady({ kind: "files", label: `本地目录 (${files.length} 文件)`, sizeBytes, files }, false);
}

async function fetchBinary(url: string): Promise<Uint8Array> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${url}`);
  return new Uint8Array(await res.arrayBuffer());
}

// Canvas 1:1 / Aspect Scaling Controller
function fitCanvas(): void {
  if (stage.hidden) return;
  const rect = canvasWrap.getBoundingClientRect();
  if (rect.width < 10 || rect.height < 10) return;

  const mode = stageScale.value || "fit";
  const srcW = canvas.width || 1280;
  const srcH = canvas.height || 720;

  let maxW = rect.width;
  let maxH = rect.height;
  if (mode === "85") {
    maxW = rect.width * 0.85;
    maxH = rect.height * 0.85;
  } else if (mode === "70") {
    maxW = rect.width * 0.7;
    maxH = rect.height * 0.7;
  }

  let w: number;
  let h: number;
  if (mode === "4:3") {
    const scale = Math.min(maxW / 4, maxH / 3);
    w = Math.floor(4 * scale);
    h = Math.floor(3 * scale);
  } else {
    const scale = Math.min(maxW / srcW, maxH / srcH);
    w = Math.floor(srcW * scale);
    h = Math.floor(srcH * scale);
  }

  canvas.style.setProperty("width", `${w}px`, "important");
  canvas.style.setProperty("height", `${h}px`, "important");
}

const resizeObserver = new ResizeObserver(() => fitCanvas());
resizeObserver.observe(canvasWrap);
const canvasAttrObserver = new MutationObserver(() => fitCanvas());
canvasAttrObserver.observe(canvas, { attributes: true, attributeFilter: ["width", "height"] });
stageScale.addEventListener("change", () => {
  optScale.value = stageScale.value;
  localStorage.setItem("cs16_scale", stageScale.value);
  fitCanvas();
});
window.addEventListener("resize", fitCanvas);
document.addEventListener("fullscreenchange", fitCanvas);

function toggleFullscreen(): void {
  if (document.fullscreenElement) {
    void document.exitFullscreen();
  } else if (stage.requestFullscreen) {
    void stage.requestFullscreen();
  }
}

function buildModernUserConfig(nick: string): string {
  const fastSwitch = optFastswitch.checked;
  const autoWep = optNoAutoswitch.checked ? 0 : 1;
  return [
    `name "${nick}"`,
    `hud_fastswitch "${fastSwitch ? 1 : 0}"`,
    `_cl_autowepswitch "${autoWep}"`,
    fastSwitch
      ? `bind "MWHEELUP" "invprev; +attack; wait; -attack"`
      : `bind "MWHEELUP" "invprev"`,
    fastSwitch
      ? `bind "MWHEELDOWN" "invnext; +attack; wait; -attack"`
      : `bind "MWHEELDOWN" "invnext"`,
    `bind "q" "lastinv"`,
    `bind "g" "drop"`,
    `bind "b" "buy"`,
    `bind "m" "chooseteam"`,
    `m_rawinput "0"`,
    `cl_mousegrab "0"`,
    `hud_capturemouse "0"`,
    `_vgui_menus "0"`,
    `sensitivity "${optSens.value}"`,
    `volume "${optVol.value}"`,
    `cl_righthand "${optRighthand.checked ? 1 : 0}"`,
    `cl_showfps "${optShowfps.checked ? 1 : 0}"`,
    ...buildCrosshairCommands(crosshairCfg),
    `fps_max "144"`,
    `rate "100000"`,
    `cl_updaterate "102"`,
    `cl_cmdrate "102"`,
    `ex_interp "0.01"`,
    "",
  ].join("\n");
}

function applyFastSwitch(eng: Xash3D, enabled: boolean): void {
  eng.Cmd_ExecuteString(`hud_fastswitch ${enabled ? 1 : 0}`);
  if (enabled) {
    eng.Cmd_ExecuteString('bind "MWHEELUP" "invprev; +attack; wait; -attack"');
    eng.Cmd_ExecuteString('bind "MWHEELDOWN" "invnext; +attack; wait; -attack"');
  } else {
    eng.Cmd_ExecuteString('bind "MWHEELUP" "invprev"');
    eng.Cmd_ExecuteString('bind "MWHEELDOWN" "invnext"');
  }
}

function applyLiveEngineSettings(eng: Xash3D, nick: string): void {
  applyFastSwitch(eng, optFastswitch.checked);
  eng.Cmd_ExecuteString(`_cl_autowepswitch ${optNoAutoswitch.checked ? 0 : 1}`);
  eng.Cmd_ExecuteString("m_rawinput 0");
  eng.Cmd_ExecuteString("cl_mousegrab 0");
  eng.Cmd_ExecuteString("hud_capturemouse 0");
  eng.Cmd_ExecuteString("_vgui_menus 0");
  eng.Cmd_ExecuteString(`sensitivity ${optSens.value}`);
  eng.Cmd_ExecuteString(`volume ${optVol.value}`);
  eng.Cmd_ExecuteString(`cl_righthand ${optRighthand.checked ? 1 : 0}`);
  eng.Cmd_ExecuteString(`cl_showfps ${optShowfps.checked ? 1 : 0}`);
  applyCrosshairToEngine(eng);
  eng.Cmd_ExecuteString("fps_max 144");
  eng.Cmd_ExecuteString(`name "${nick}"`);
}

async function startGame(mode: PlayMode): Promise<void> {
  if (!assetSource || isLaunching) return;
  isLaunching = true;

  const nick = safeEscape(inputName.value || "Player");
  localStorage.setItem("cs16_name", nick);
  const room = sanitizeRoom(inputRoom.value);
  inputRoom.value = room;
  const map = selectedMap;
  const renderer = selectRenderer.value as "gles3compat" | "soft";
  const relayUrl = inputRelay.value.trim() || DEFAULT_RELAY;
  const botCount = Number(selectBotCount.value || 0);
  const botDiff = Number(selectBotDiff.value || 1);
  const buyTime = selectBuytime.value || "3";
  const freezeTime = selectFreezetime.value || "3";

  // Sync in-game controls from pre-game settings
  escName.value = nick;
  escMapSelect.value = map;
  escSens.value = optSens.value;
  escSensVal.textContent = Number(optSens.value).toFixed(1);
  escVol.value = optVol.value;
  escVolVal.textContent = Number(optVol.value).toFixed(2);
  escFastswitch.checked = optFastswitch.checked;
  escRighthand.checked = optRighthand.checked;
  escShowfps.checked = optShowfps.checked;
  escBuytime.value = buyTime;
  stageScale.value = optScale.value;

  lobby.hidden = true;
  topbar.hidden = true;
  stage.hidden = false;
  logPanel.hidden = true;
  escMenu.hidden = true;
  loadingOverlay.hidden = false;
  loadingText.textContent = mode === "solo" ? "正在初始化本地引擎..." : "正在连接 Cloudflare 联机房间...";
  stageMode.textContent =
    mode === "host" ? `房主 · ${room} · ${map}` : mode === "join" ? `联机 · ${room}` : `练习 · ${map}`;
  fitCanvas();

  let targetHostIp = "10.0.0.1";

  try {
    relay = new CloudflareRelayNet({
      onOpen: () => {
        relayBadge.textContent = t(currentLang, "relay_connected");
        relayBadge.className = "pill pill-ok";
      },
      onClose: (reason) => {
        relayBadge.textContent = t(currentLang, "relay_closed");
        relayBadge.className = "pill pill-muted";
        log(`[Relay] 连接关闭: ${reason}`);
      },
      onError: (err) => log(`[Relay] 错误: ${err}`),
      onPing: (rtt) => {
        pingBadge.textContent = `${rtt} ms`;
        stagePing.textContent = `${rtt} ms`;
      },
      onRoomUpdate: (snap) => {
        updateRoomUI(snap);
        if (snap.hostIp) currentHostIp = snap.hostIp;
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
      currentHostIp = targetHostIp;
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
    engine = new Xash3D({
      canvas,
      renderer,
      arguments: ["-windowed", "-game", "cstrike", "+_vgui_menus", "0"],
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

    hasRunEngine = true;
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
      // exists
    }

    await mountAssetsToFS(fs, gameRoot, assetSource, (ratio, text) => {
      loadingText.textContent = `${text} (${Math.round(ratio * 100)}%)`;
    });

    loadingText.textContent = "正在挂载引擎配置与附加包...";
    try {
      const valveExtras = await fetchBinary("./engine/valve/extras.pk3");
      fs.writeFile(`${gameRoot}/valve/extras.pk3`, valveExtras);
    } catch (e) {
      log(`valve/extras.pk3 跳过: ${String(e)}`);
    }
    try {
      const csExtras = await fetchBinary("./engine/cstrike/extras.pk3");
      fs.writeFile(`${gameRoot}/cstrike/extras.pk3`, csExtras);
    } catch (e) {
      log(`cstrike/extras.pk3 跳过: ${String(e)}`);
    }

    // Write CS2-style modern defaults into userconfig.cfg so they survive config.cfg execution
    const cfgBytes = new TextEncoder().encode(buildModernUserConfig(nick));
    try {
      fs.mkdir(`${gameRoot}/cstrike/userconfig.d`);
    } catch {
      // exists
    }
    fs.writeFile(`${gameRoot}/cstrike/userconfig.cfg`, cfgBytes);
    fs.writeFile(`${gameRoot}/cstrike/userconfig.d/userconfig.cfg`, cfgBytes);

    // Write match rules (mp_buytime / mp_freezetime) into listenserver.cfg so map changes preserve them
    const listenCfg = new TextEncoder().encode(
      [
        "sv_aim 0",
        "pausable 0",
        "sv_maxspeed 320",
        "sv_cheats 0",
        `mp_buytime ${buyTime}`,
        `mp_freezetime ${freezeTime}`,
        "",
      ].join("\n"),
    );
    fs.writeFile(`${gameRoot}/cstrike/listenserver.cfg`, listenCfg);

    fs.chdir(gameRoot);
    loadingOverlay.hidden = true;
    updateCrosshairOverlayVisibility();
    const wrapRect = canvasWrap.getBoundingClientRect();
    if (wrapRect.width >= 320 && wrapRect.height >= 240) {
      canvas.width = Math.round(wrapRect.width);
      canvas.height = Math.round(wrapRect.height);
    }
    fitCanvas();
    engine.main();
    canvas.focus();
    setTimeout(fitCanvas, 500);
    setTimeout(fitCanvas, 1500);

    const eng = engine;
    const readyPromise = Promise.race([
      eng.waitLog("execing config.cfg", undefined, 15000).catch(() => ""),
      new Promise<string>((r) => setTimeout(() => r(""), 4000)),
    ]);
    void readyPromise.then(() => {
      setTimeout(() => {
        if (engine !== eng) return;
        applyLiveEngineSettings(eng, nick);
        if (mode === "host") {
          eng.Cmd_ExecuteString("sv_lan 1");
          eng.Cmd_ExecuteString("maxplayers 16");
          eng.Cmd_ExecuteString(`mp_buytime ${buyTime}`);
          eng.Cmd_ExecuteString(`mp_freezetime ${freezeTime}`);
          eng.Cmd_ExecuteString(`map ${map}`);
          log(`房主建房指令已发送: map ${map} (购买时间 ${buyTime} 分钟, 冻结 ${freezeTime} 秒)`);
        } else if (mode === "join") {
          eng.Cmd_ExecuteString(`connect ${targetHostIp}:27015`);
          log(`正在连接房主: connect ${targetHostIp}:27015`);
        } else {
          eng.Cmd_ExecuteString("maxplayers 16");
          eng.Cmd_ExecuteString(`mp_buytime ${buyTime}`);
          eng.Cmd_ExecuteString(`mp_freezetime ${freezeTime}`);
          eng.Cmd_ExecuteString(`map ${map}`);
          log(`练习模式已启动: map ${map} (购买时间 ${buyTime} 分钟, 冻结 ${freezeTime} 秒)`);
        }
        // Populate Bots & re-apply buytime/crosshair after map loads
        setTimeout(() => {
          if (engine !== eng) return;
          applyCrosshairToEngine(eng);
          if (mode !== "join") {
            eng.Cmd_ExecuteString(`mp_buytime ${buyTime}`);
            eng.Cmd_ExecuteString(`mp_freezetime ${freezeTime}`);
            if (botCount > 0) {
              eng.Cmd_ExecuteString(`bot_difficulty ${botDiff}`);
              eng.Cmd_ExecuteString(`bot_quota ${botCount}`);
              log(`已自动添加 ${botCount} 个 Bot (难度 ${botDiff})`);
            }
          }
        }, 2200);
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
  if (document.fullscreenElement) {
    void document.exitFullscreen();
  }
  // Clean reload after a WASM session prevents stale Emscripten SDL/GL state on 2nd match
  if (hasRunEngine) {
    window.location.reload();
    return;
  }
  stage.hidden = true;
  escMenu.hidden = true;
  topbar.hidden = false;
  lobby.hidden = false;
  loadingOverlay.hidden = true;
}

function setEscMenuOpen(open: boolean): void {
  if (stage.hidden) return;
  escMenu.hidden = !open;
  if (open) {
    try {
      document.exitPointerLock?.();
    } catch {
      // ignore
    }
    (document.activeElement as HTMLElement | null)?.blur?.();
  } else {
    canvas.focus();
  }
  updateCrosshairOverlayVisibility();
}

function toggleEscMenu(): void {
  setEscMenuOpen(escMenu.hidden);
}

// Intercept ESC cleanly
window.addEventListener(
  "keydown",
  (e) => {
    if (e.key === "Escape" && !stage.hidden && loadingOverlay.hidden) {
      e.preventDefault();
      e.stopPropagation();
      toggleEscMenu();
    }
  },
  true,
);

// Prevent browser page scroll when scrolling weapon wheel on canvas
canvas.addEventListener(
  "wheel",
  (e) => {
    if (!stage.hidden && escMenu.hidden) {
      e.preventDefault();
    }
  },
  { passive: false },
);

canvas.addEventListener("mousedown", () => {
  if (escMenu.hidden) {
    (document.activeElement as HTMLElement | null)?.blur?.();
    canvas.focus();
  }
});

// Top CS2 Navigation Tabs
document.querySelectorAll<HTMLButtonElement>(".nav-tab").forEach((tabBtn) => {
  tabBtn.addEventListener("click", () => {
    const target = tabBtn.dataset.tab;
    document.querySelectorAll<HTMLButtonElement>(".nav-tab").forEach((b) =>
      b.classList.toggle("active", b === tabBtn),
    );
    document.querySelectorAll<HTMLElement>(".tab-view").forEach((v) => {
      v.hidden = v.id !== `tab-${target}`;
    });
    if (target === "lobby") void refreshRoomInfo();
  });
});

// Play Mode Pills
document.querySelectorAll<HTMLButtonElement>(".mode-pill").forEach((btn) => {
  btn.addEventListener("click", () => {
    currentMode = (btn.dataset.mode as PlayMode) || "solo";
    updateModeUI();
  });
});

// Map Card Selection
document.querySelectorAll<HTMLButtonElement>(".map-card").forEach((card) => {
  card.addEventListener("click", () => {
    selectedMap = card.dataset.map || "de_dust2";
    const title = card.querySelector(".map-title")?.textContent || selectedMap;
    selectedMapLabel.textContent = `${selectedMap} · ${title}`;
    document.querySelectorAll<HTMLButtonElement>(".map-card").forEach((c) =>
      c.classList.toggle("active", c === card),
    );
  });
});

// Asset Inputs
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

const onZipChange = (input: HTMLInputElement) => {
  const file = input.files?.[0];
  if (file) void handleZipFile(file);
};
inputZip.addEventListener("change", () => onZipChange(inputZip));
bannerInputZip.addEventListener("change", () => onZipChange(bannerInputZip));
inputDir.addEventListener("change", () => handlePickedDirectory(inputDir.files));
bannerInputDir.addEventListener("change", () => handlePickedDirectory(bannerInputDir.files));

btnLoadUrl.addEventListener("click", () => {
  const u = inputAssetsUrl.value.trim();
  if (u) void handleZipFromUrl(u);
});

btnClearCache.addEventListener("click", async () => {
  await clearCachedZip();
  assetSource = null;
  assetBadge.textContent = t(currentLang, "asset_unloaded");
  assetBadge.className = "pill pill-warn";
  assetBanner.hidden = false;
  btnGo.disabled = true;
  btnClearCache.hidden = true;
  log("已清除浏览器本地资源缓存");
});

// GO Button
btnGo.addEventListener("click", () => void startGame(currentMode));
btnRefreshRoom.addEventListener("click", () => void refreshRoomInfo());
btnCopyInvite.addEventListener("click", copyInviteLink);
btnStageInvite.addEventListener("click", copyInviteLink);

// Pre-game Settings Sync
optSens.addEventListener("input", () => {
  optSensVal.textContent = Number(optSens.value).toFixed(1);
  escSens.value = optSens.value;
  escSensVal.textContent = optSensVal.textContent;
  localStorage.setItem("cs16_sens", optSens.value);
});
optVol.addEventListener("input", () => {
  optVolVal.textContent = Number(optVol.value).toFixed(2);
  escVol.value = optVol.value;
  escVolVal.textContent = optVolVal.textContent;
  localStorage.setItem("cs16_vol", optVol.value);
});
optScale.addEventListener("change", () => {
  stageScale.value = optScale.value;
  localStorage.setItem("cs16_scale", optScale.value);
});

// Stage & ESC Menu Handlers
btnOpenMenu.addEventListener("click", toggleEscMenu);
btnEscResume.addEventListener("click", () => setEscMenuOpen(false));
escMenu.addEventListener("click", (e) => {
  if (e.target === escMenu) setEscMenuOpen(false);
});

escMenu.querySelectorAll<HTMLButtonElement>("[data-cmd]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const cmd = btn.dataset.cmd;
    if (!cmd || !engine) return;
    engine.Cmd_ExecuteString(cmd);
    log(`> ${cmd}`);
    if (!cmd.startsWith("bot_")) {
      setEscMenuOpen(false);
    }
  });
});

btnEscReconnect.addEventListener("click", () => {
  if (!engine) return;
  engine.Cmd_ExecuteString(`connect ${currentHostIp}:27015`);
  log(`> connect ${currentHostIp}:27015`);
  setEscMenuOpen(false);
});

btnEscMap.addEventListener("click", () => {
  if (!engine) return;
  const m = escMapSelect.value;
  engine.Cmd_ExecuteString(`changelevel ${m}`);
  relay?.setMap(m);
  log(`> changelevel ${m}`);
  setEscMenuOpen(false);
});

btnEscName.addEventListener("click", () => {
  if (!engine) return;
  const nick = safeEscape(escName.value);
  inputName.value = nick;
  localStorage.setItem("cs16_name", nick);
  engine.Cmd_ExecuteString(`name "${nick}"`);
  log(`> name "${nick}"`);
});

escSens.addEventListener("input", () => {
  escSensVal.textContent = Number(escSens.value).toFixed(1);
  optSens.value = escSens.value;
  optSensVal.textContent = escSensVal.textContent;
  localStorage.setItem("cs16_sens", escSens.value);
  engine?.Cmd_ExecuteString(`sensitivity ${escSens.value}`);
});

escVol.addEventListener("input", () => {
  escVolVal.textContent = Number(escVol.value).toFixed(2);
  optVol.value = escVol.value;
  optVolVal.textContent = escVolVal.textContent;
  localStorage.setItem("cs16_vol", escVol.value);
  engine?.Cmd_ExecuteString(`volume ${escVol.value}`);
});

escFastswitch.addEventListener("change", () => {
  optFastswitch.checked = escFastswitch.checked;
  if (engine) applyFastSwitch(engine, escFastswitch.checked);
});
escRighthand.addEventListener("change", () => {
  optRighthand.checked = escRighthand.checked;
  engine?.Cmd_ExecuteString(`cl_righthand ${escRighthand.checked ? 1 : 0}`);
});
escShowfps.addEventListener("change", () => {
  optShowfps.checked = escShowfps.checked;
  engine?.Cmd_ExecuteString(`cl_showfps ${escShowfps.checked ? 1 : 0}`);
});
escBuytime.addEventListener("change", () => {
  selectBuytime.value = escBuytime.value;
  localStorage.setItem("cs16_buytime", escBuytime.value);
  engine?.Cmd_ExecuteString(`mp_buytime ${escBuytime.value}`);
  log(`> mp_buytime ${escBuytime.value}`);
});
selectBuytime.addEventListener("change", () => {
  escBuytime.value = selectBuytime.value;
  localStorage.setItem("cs16_buytime", selectBuytime.value);
});
selectFreezetime.addEventListener("change", () => {
  localStorage.setItem("cs16_freezetime", selectFreezetime.value);
});

// ESC Menu Sub-Tabs (Match vs CS2 Crosshair)
document.querySelectorAll<HTMLButtonElement>(".esc-tab").forEach((tabBtn) => {
  tabBtn.addEventListener("click", () => {
    const tName = tabBtn.dataset.escTab;
    document.querySelectorAll<HTMLButtonElement>(".esc-tab").forEach((b) =>
      b.classList.toggle("active", b === tabBtn),
    );
    escPaneMain.hidden = tName !== "main";
    escPaneCrosshair.hidden = tName !== "crosshair";
  });
});

selectLang.addEventListener("change", () => setLanguage(selectLang.value === "en" ? "en" : "zh"));
escLang.addEventListener("change", () => setLanguage(escLang.value === "en" ? "en" : "zh"));

btnEscInvite.addEventListener("click", copyInviteLink);
btnEscFullscreen.addEventListener("click", toggleFullscreen);
btnFullscreen.addEventListener("click", toggleFullscreen);
btnEscLog.addEventListener("click", () => {
  logPanel.hidden = !logPanel.hidden;
  setEscMenuOpen(false);
});
btnToggleLog.addEventListener("click", () => {
  logPanel.hidden = !logPanel.hidden;
});
btnClearLog.addEventListener("click", () => {
  logOutput.textContent = "";
});
btnQuit.addEventListener("click", quitGame);
btnEscQuit.addEventListener("click", quitGame);

consoleForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const cmd = consoleInput.value.trim();
  if (!cmd || !engine) return;
  engine.Cmd_ExecuteString(cmd);
  log(`> ${cmd}`);
  consoleInput.value = "";
  consoleInput.blur();
  canvas.focus();
});

async function bootstrap(): Promise<void> {
  lobbyXhEditor = mountCrosshairEditor(lobbyCrosshairRoot, crosshairCfg, currentLang, onCrosshairChange);
  escXhEditor = mountCrosshairEditor(escCrosshairRoot, crosshairCfg, currentLang, onCrosshairChange);
  renderCrosshairSvg(cs2CrosshairOverlay, crosshairCfg);
  setLanguage(currentLang);

  // Restore saved preferences
  const savedSens = localStorage.getItem("cs16_sens");
  if (savedSens) {
    optSens.value = savedSens;
    optSensVal.textContent = Number(savedSens).toFixed(1);
  }
  const savedVol = localStorage.getItem("cs16_vol");
  if (savedVol) {
    optVol.value = savedVol;
    optVolVal.textContent = Number(savedVol).toFixed(2);
  }
  const savedScale = localStorage.getItem("cs16_scale");
  if (savedScale) {
    optScale.value = savedScale;
    stageScale.value = savedScale;
  }
  const savedBuytime = localStorage.getItem("cs16_buytime");
  if (savedBuytime) {
    selectBuytime.value = savedBuytime;
    escBuytime.value = savedBuytime;
  }
  const savedFreezetime = localStorage.getItem("cs16_freezetime");
  if (savedFreezetime) {
    selectFreezetime.value = savedFreezetime;
  }

  const params = new URLSearchParams(window.location.search);
  const urlRoom = params.get("room");
  const urlAssets = params.get("assets");
  const urlRelay = params.get("relay");

  inputName.value = localStorage.getItem("cs16_name") || `Player${Math.floor(100 + Math.random() * 899)}`;
  inputRoom.value = sanitizeRoom(urlRoom || "dust2");
  if (urlRelay) inputRelay.value = urlRelay;

  // If opened from an invite link (?room=xxx), default directly to Join mode!
  if (urlRoom) {
    currentMode = "join";
  }
  updateModeUI();
  void refreshRoomInfo();

  if (urlAssets) {
    inputAssetsUrl.value = urlAssets;
    void handleZipFromUrl(urlAssets);
    return;
  }

  const cached = await loadCachedZip();
  if (cached && cached.byteLength > 1024 * 1024) {
    setAssetReady(
      { kind: "zip", label: "IndexedDB 缓存 valve.zip", sizeBytes: cached.byteLength, zipData: cached },
      true,
    );
    return;
  }

  if (await probeUrlExists("./valve.zip")) {
    log("检测到同级 ./valve.zip，正在自动加载...");
    void handleZipFromUrl("./valve.zip");
  }
}

void bootstrap();
