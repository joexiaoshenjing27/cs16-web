export type Lang = "zh" | "en";

const STORAGE_KEY = "cs16_lang";

export function getSavedLang(): Lang {
  const raw = localStorage.getItem(STORAGE_KEY);
  return raw === "en" ? "en" : "zh";
}

export function saveLang(lang: Lang): void {
  localStorage.setItem(STORAGE_KEY, lang);
}

const dict: Record<Lang, Record<string, string>> = {
  zh: {
    subtitle: "Xash3D FWGS WebAssembly · Cloudflare Durable Objects 联机",
    relay_disconnected: "未连接中继",
    relay_online: "中继在线",
    relay_connected: "已连接中继",
    relay_unreachable: "中继不可达",
    relay_closed: "中继已断开",
    copy_invite: "复制邀请链接",
    copied: "已复制!",
    asset_title: "1. 游戏资源 (valve / cstrike)",
    asset_unloaded: "未加载",
    asset_hint:
      "GitHub Pages 不托管版权游戏文件。首次游玩请选择你的 valve.zip（或包含 valve 与 cstrike 的目录），会自动缓存到浏览器本地。",
    drop_title: "拖入 valve.zip 到这里",
    drop_sub: "或点击下方按钮选择文件 / 文件夹",
    pick_zip: "选择 valve.zip",
    pick_dir: "选择游戏目录",
    clear_cache: "清除缓存",
    adv_remote: "高级：从远程 URL 加载 valve.zip（如 Cloudflare R2）",
    download_load: "下载加载",
    lobby_title: "2. 联机大厅 (Cloudflare)",
    online_count: "{n} 人在线",
    player_name: "玩家昵称",
    room_id: "房间号 (Room ID)",
    map_label: "地图 (房主建房时生效)",
    renderer_label: "渲染器",
    render_webgl2: "WebGL2 (推荐)",
    render_soft: "软件渲染 (兼容)",
    btn_host: "创建联机房间 (Host)",
    btn_join: "加入联机房间 (Join)",
    btn_solo: "单人 / 本地游戏",
    room_members: "房间成员",
    refresh: "刷新",
    room_empty: "点击“刷新”或加入房间查看在线玩家",
    adv_relay: "高级：Cloudflare Relay 地址",
    btn_menu: "☰ 菜单 (ESC)",
    console_placeholder: "控制台指令，如: changelevel de_inferno",
    btn_exec: "执行",
    btn_invite_short: "复制邀请",
    btn_log: "日志",
    btn_fullscreen: "全屏",
    btn_quit: "退出",
    esc_title: "CS 1.6 游戏菜单",
    esc_sub: "按 ESC 返回游戏 · 点击画面锁定视角 · 原生 HUD 字体受 WASM 位图字体限制为英文，本菜单与 Bot 已汉化",
    esc_resume: "继续游戏",
    esc_quick: "快捷操作",
    esc_join_t: "加入匪徒 (T)",
    esc_join_ct: "加入警察 (CT)",
    esc_join_auto: "自动选队",
    esc_spec: "观战模式",
    esc_buy: "购买武器 (B)",
    esc_chooseteam: "重新选队 (M)",
    esc_console: "原生控制台 (~)",
    esc_native_opts: "原生设置菜单",
    esc_bots: "机器人 (Bot · 中文语言包)",
    esc_bot_add: "添加 Bot",
    esc_bot_add_t: "添加匪徒 Bot",
    esc_bot_add_ct: "添加警察 Bot",
    esc_bot_kick: "清空所有 Bot",
    esc_switch_map: "切换地图",
    esc_btn_switch: "切换",
    esc_settings: "游戏与语言设置（实时生效）",
    esc_lang: "界面与 Bot 语言 (Language)",
    esc_name: "玩家昵称",
    esc_rename: "改名",
    esc_sens: "鼠标灵敏度",
    esc_vol: "游戏音量",
    esc_righthand: "右手持枪",
    esc_showfps: "显示 FPS",
    esc_dynxhair: "动态准星",
    esc_multi_win: "联机与窗口",
    esc_fullscreen_long: "全屏游戏",
    esc_view_log: "查看引擎日志",
    esc_return_lobby: "返回大厅",
    loading_engine: "正在启动 Xash3D 引擎...",
    log_title: "引擎 / 联机日志",
    clear: "清空",
    in_game: "游戏中",
    mode_host: "房主 · {room} · {map}",
    mode_join: "联机 · {room}",
    mode_solo: "单人 · {map}",
    asset_ready_badge: "已就绪 ({mb} MB{cached})",
    cached_suffix: " · 缓存",
    lang_switched: "语言已切换为: 简体中文 (Bot: yb_language chs)",
  },
  en: {
    subtitle: "Xash3D FWGS WebAssembly · Cloudflare Durable Objects Multiplayer",
    relay_disconnected: "Relay Disconnected",
    relay_online: "Relay Online",
    relay_connected: "Relay Connected",
    relay_unreachable: "Relay Unreachable",
    relay_closed: "Relay Closed",
    copy_invite: "Copy Invite",
    copied: "Copied!",
    asset_title: "1. Game Assets (valve / cstrike)",
    asset_unloaded: "Not Loaded",
    asset_hint:
      "GitHub Pages does not host copyrighted game assets. Select your valve.zip (or a folder containing valve and cstrike). It will be cached locally in your browser.",
    drop_title: "Drop valve.zip here",
    drop_sub: "or use the buttons below to choose a file or folder",
    pick_zip: "Choose valve.zip",
    pick_dir: "Choose Game Folder",
    clear_cache: "Clear Cache",
    adv_remote: "Advanced: Load valve.zip from remote URL (e.g. Cloudflare R2)",
    download_load: "Download",
    lobby_title: "2. Multiplayer Lobby (Cloudflare)",
    online_count: "{n} online",
    player_name: "Nickname",
    room_id: "Room ID",
    map_label: "Map (Host only)",
    renderer_label: "Renderer",
    render_webgl2: "WebGL2 (Recommended)",
    render_soft: "Software (Fallback)",
    btn_host: "Host Room",
    btn_join: "Join Room",
    btn_solo: "Solo / Local",
    room_members: "Players",
    refresh: "Refresh",
    room_empty: "Click Refresh or join a room to view players",
    adv_relay: "Advanced: Cloudflare Relay URL",
    btn_menu: "☰ Menu (ESC)",
    console_placeholder: "Console cmd, e.g. changelevel de_inferno",
    btn_exec: "Run",
    btn_invite_short: "Invite",
    btn_log: "Logs",
    btn_fullscreen: "Fullscreen",
    btn_quit: "Quit",
    esc_title: "CS 1.6 Game Menu",
    esc_sub: "Press ESC to resume · Click canvas to lock mouse look",
    esc_resume: "Resume",
    esc_quick: "Quick Actions",
    esc_join_t: "Join Terrorist (T)",
    esc_join_ct: "Join CT",
    esc_join_auto: "Auto-Select",
    esc_spec: "Spectator",
    esc_buy: "Buy Menu (B)",
    esc_chooseteam: "Choose Team (M)",
    esc_console: "Native Console (~)",
    esc_native_opts: "Native Options",
    esc_bots: "Bots (YaPB)",
    esc_bot_add: "Add Bot",
    esc_bot_add_t: "Add T Bot",
    esc_bot_add_ct: "Add CT Bot",
    esc_bot_kick: "Kick All Bots",
    esc_switch_map: "Change Map",
    esc_btn_switch: "Switch",
    esc_settings: "Game & Language Settings (Live)",
    esc_lang: "UI & Bot Language",
    esc_name: "Nickname",
    esc_rename: "Apply",
    esc_sens: "Mouse Sensitivity",
    esc_vol: "Volume",
    esc_righthand: "Right-hand",
    esc_showfps: "Show FPS",
    esc_dynxhair: "Dynamic Crosshair",
    esc_multi_win: "Multiplayer & Window",
    esc_fullscreen_long: "Fullscreen",
    esc_view_log: "Toggle Logs",
    esc_return_lobby: "Leave to Lobby",
    loading_engine: "Starting Xash3D engine...",
    log_title: "Engine / Relay Logs",
    clear: "Clear",
    in_game: "In Game",
    mode_host: "Host · {room} · {map}",
    mode_join: "Joined · {room}",
    mode_solo: "Solo · {map}",
    asset_ready_badge: "Ready ({mb} MB{cached})",
    cached_suffix: " · Cached",
    lang_switched: "Language switched to: English (Bot: yb_language en)",
  },
};

export function t(lang: Lang, key: string, vars?: Record<string, string | number>): string {
  let text = dict[lang][key] ?? dict.zh[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      text = text.replace(`{${k}}`, String(v));
    }
  }
  return text;
}

export function applyI18n(lang: Lang): void {
  document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
  document.querySelectorAll<HTMLElement>("[data-i18n]").forEach((el) => {
    const key = el.dataset.i18n;
    if (key) el.textContent = t(lang, key);
  });
  document.querySelectorAll<HTMLInputElement>("[data-i18n-placeholder]").forEach((el) => {
    const key = el.dataset.i18nPlaceholder;
    if (key) el.placeholder = t(lang, key);
  });
}
