import type { Lang } from "./i18n";

export type CrosshairMode = "cs2" | "native";
export type NativeCrosshairSize = "auto" | "small" | "medium" | "large";

export interface CrosshairConfig {
  mode: CrosshairMode;
  dot: boolean;
  tStyle: boolean;
  length: number;           // 0 .. 12 (step 0.5)
  thickness: number;        // 0.5 .. 6 (step 0.5)
  gap: number;              // -5 .. 10 (step 0.5)
  outline: boolean;
  outlineThickness: number; // 0.5 .. 3 (step 0.5)
  alpha: number;            // 50 .. 255
  color: string;            // #rrggbb
  nativeSize: NativeCrosshairSize;
  nativeDynamic: boolean;
  nativeTranslucent: boolean;
}

export const DEFAULT_CROSSHAIR: CrosshairConfig = {
  mode: "cs2",
  dot: false,
  tStyle: false,
  length: 3,
  thickness: 1,
  gap: -1,
  outline: true,
  outlineThickness: 1,
  alpha: 240,
  color: "#00ff00",
  nativeSize: "small",
  nativeDynamic: false,
  nativeTranslucent: false,
};

export interface CrosshairPreset {
  id: string;
  labelZh: string;
  labelEn: string;
  config: Partial<CrosshairConfig>;
}

export const CROSSHAIR_PRESETS: CrosshairPreset[] = [
  {
    id: "cs2_default",
    labelZh: "CS2 默认绿",
    labelEn: "CS2 Default",
    config: {
      mode: "cs2",
      dot: false,
      tStyle: false,
      length: 3,
      thickness: 1,
      gap: -1,
      outline: true,
      outlineThickness: 1,
      alpha: 240,
      color: "#00ff00",
    },
  },
  {
    id: "s1mple",
    labelZh: "s1mple 青色",
    labelEn: "s1mple Cyan",
    config: {
      mode: "cs2",
      dot: false,
      tStyle: false,
      length: 2,
      thickness: 1,
      gap: -2,
      outline: true,
      outlineThickness: 1,
      alpha: 255,
      color: "#00ffff",
    },
  },
  {
    id: "niko",
    labelZh: "NiKo 极简白",
    labelEn: "NiKo White",
    config: {
      mode: "cs2",
      dot: false,
      tStyle: false,
      length: 1.5,
      thickness: 1,
      gap: -3,
      outline: false,
      outlineThickness: 1,
      alpha: 255,
      color: "#ffffff",
    },
  },
  {
    id: "donk",
    labelZh: "Donk 小十字+点",
    labelEn: "Donk Dot",
    config: {
      mode: "cs2",
      dot: true,
      tStyle: false,
      length: 2,
      thickness: 1,
      gap: -2,
      outline: true,
      outlineThickness: 1,
      alpha: 255,
      color: "#00ff66",
    },
  },
  {
    id: "t_style",
    labelZh: "T 形爆头",
    labelEn: "T-Style",
    config: {
      mode: "cs2",
      dot: false,
      tStyle: true,
      length: 3,
      thickness: 1,
      gap: -1,
      outline: true,
      outlineThickness: 1,
      alpha: 245,
      color: "#ffe600",
    },
  },
  {
    id: "native_16",
    labelZh: "CS 1.6 原生",
    labelEn: "CS 1.6 Native",
    config: {
      mode: "native",
      nativeSize: "small",
      nativeDynamic: false,
      nativeTranslucent: false,
      color: "#00ff00",
    },
  },
];

const QUICK_COLORS = [
  { name: "绿", hex: "#00ff00" },
  { name: "青", hex: "#00ffff" },
  { name: "黄", hex: "#ffe600" },
  { name: "白", hex: "#ffffff" },
  { name: "红", hex: "#ff3b3b" },
  { name: "粉", hex: "#ff55ff" },
];

const STORAGE_KEY = "cs16_crosshair_v1";

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function loadCrosshairConfig(): CrosshairConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CROSSHAIR };
    const parsed = JSON.parse(raw) as Partial<CrosshairConfig>;
    return {
      ...DEFAULT_CROSSHAIR,
      ...parsed,
      length: clamp(Number(parsed.length ?? DEFAULT_CROSSHAIR.length), 0, 12),
      thickness: clamp(Number(parsed.thickness ?? DEFAULT_CROSSHAIR.thickness), 0.5, 6),
      gap: clamp(Number(parsed.gap ?? DEFAULT_CROSSHAIR.gap), -5, 10),
      outlineThickness: clamp(Number(parsed.outlineThickness ?? DEFAULT_CROSSHAIR.outlineThickness), 0.5, 3),
      alpha: clamp(Number(parsed.alpha ?? DEFAULT_CROSSHAIR.alpha), 50, 255),
    };
  } catch {
    return { ...DEFAULT_CROSSHAIR };
  }
}

export function saveCrosshairConfig(cfg: CrosshairConfig): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
}

export function hexToRgbString(hex: string): string {
  const clean = hex.replace("#", "").trim();
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return "0 255 0";
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `${r} ${g} ${b}`;
}

export function buildCrosshairCommands(cfg: CrosshairConfig): string[] {
  if (cfg.mode === "cs2") {
    // In CS 1.6 / Xash3D, `crosshair 0` only hides sniper scope dot;
    // additive translucent + pure black ("0 0 0") makes the native rifle/pistol crosshair 100% invisible.
    return [
      "crosshair 1",
      'cl_crosshair_color "0 0 0"',
      'cl_crosshair_translucent "1"',
      'cl_dynamiccrosshair "0"',
    ];
  }
  const rgb = hexToRgbString(cfg.color);
  return [
    "crosshair 1",
    `cl_crosshair_color "${rgb}"`,
    `cl_crosshair_size "${cfg.nativeSize}"`,
    `cl_dynamiccrosshair "${cfg.nativeDynamic ? 1 : 0}"`,
    `cl_crosshair_translucent "${cfg.nativeTranslucent ? 1 : 0}"`,
  ];
}

export function exportCrosshairConsoleCommands(cfg: CrosshairConfig): string {
  const [r, g, b] = hexToRgbString(cfg.color).split(" ");
  return [
    `cl_crosshairsize ${cfg.length}`,
    `cl_crosshairthickness ${cfg.thickness}`,
    `cl_crosshairgap ${cfg.gap}`,
    `cl_crosshairdot ${cfg.dot ? 1 : 0}`,
    `cl_crosshair_t ${cfg.tStyle ? 1 : 0}`,
    `cl_crosshair_drawoutline ${cfg.outline ? 1 : 0}`,
    `cl_crosshair_outlinethickness ${cfg.outlineThickness}`,
    `cl_crosshairalpha ${cfg.alpha}`,
    `cl_crosshaircolor_r ${r}`,
    `cl_crosshaircolor_g ${g}`,
    `cl_crosshaircolor_b ${b}`,
  ].join("; ");
}

export function importCrosshairConsoleCommands(
  input: string,
  base: CrosshairConfig,
): CrosshairConfig | null {
  const text = input.trim();
  if (!text) return null;

  const next: CrosshairConfig = { ...base, mode: "cs2" };
  let matched = false;
  let r: number | null = null;
  let g: number | null = null;
  let b: number | null = null;

  const re = /([a-zA-Z0-9_]+)\s+["']?(-?\d+(?:\.\d+)?)["']?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const key = m[1].toLowerCase();
    const val = Number(m[2]);
    if (Number.isNaN(val)) continue;
    switch (key) {
      case "cl_crosshairsize":
        next.length = clamp(val, 0, 12);
        matched = true;
        break;
      case "cl_crosshairthickness":
        next.thickness = clamp(val, 0.5, 6);
        matched = true;
        break;
      case "cl_crosshairgap":
        next.gap = clamp(val, -5, 10);
        matched = true;
        break;
      case "cl_crosshairdot":
        next.dot = val >= 1;
        matched = true;
        break;
      case "cl_crosshair_t":
        next.tStyle = val >= 1;
        matched = true;
        break;
      case "cl_crosshair_drawoutline":
        next.outline = val >= 1;
        matched = true;
        break;
      case "cl_crosshair_outlinethickness":
        next.outlineThickness = clamp(val, 0.5, 3);
        matched = true;
        break;
      case "cl_crosshairalpha":
        next.alpha = clamp(Math.round(val), 50, 255);
        matched = true;
        break;
      case "cl_crosshaircolor_r":
        r = clamp(Math.round(val), 0, 255);
        matched = true;
        break;
      case "cl_crosshaircolor_g":
        g = clamp(Math.round(val), 0, 255);
        matched = true;
        break;
      case "cl_crosshaircolor_b":
        b = clamp(Math.round(val), 0, 255);
        matched = true;
        break;
      case "cl_crosshaircolor":
        if (val === 0) next.color = "#ff3b3b";
        else if (val === 1) next.color = "#00ff00";
        else if (val === 2) next.color = "#ffe600";
        else if (val === 3) next.color = "#4da6ff";
        else if (val === 4) next.color = "#00ffff";
        matched = true;
        break;
    }
  }

  if (r !== null || g !== null || b !== null) {
    const [br, bg, bb] = hexToRgbString(next.color).split(" ").map(Number);
    const toHex = (n: number) => n.toString(16).padStart(2, "0");
    next.color = `#${toHex(r ?? br)}${toHex(g ?? bg)}${toHex(b ?? bb)}`;
  }

  return matched ? next : null;
}

export function renderCrosshairSvg(svg: SVGSVGElement, cfg: CrosshairConfig): void {
  const ns = "http://www.w3.org/2000/svg";
  while (svg.firstChild) svg.removeChild(svg.firstChild);

  const opacity = clamp(cfg.alpha / 255, 0.15, 1);
  const thick = Math.max(1, cfg.thickness * 2);
  const len = Math.max(0, cfg.length * 3);
  // CS2 gap: 0 maps to ~4px from center; negative brings bars closer
  const gapPx = Math.max(0, cfg.gap * 2 + 4);
  const outlineW = cfg.outline ? Math.max(0.5, cfg.outlineThickness) : 0;

  const rects: Array<{ x: number; y: number; w: number; h: number }> = [];

  if (len > 0) {
    // Left
    rects.push({ x: -(gapPx + len), y: -thick / 2, w: len, h: thick });
    // Right
    rects.push({ x: gapPx, y: -thick / 2, w: len, h: thick });
    // Bottom
    rects.push({ x: -thick / 2, y: gapPx, w: thick, h: len });
    // Top (hidden when T-style)
    if (!cfg.tStyle) {
      rects.push({ x: -thick / 2, y: -(gapPx + len), w: thick, h: len });
    }
  }

  if (cfg.dot) {
    const d = Math.max(2, thick);
    rects.push({ x: -d / 2, y: -d / 2, w: d, h: d });
  }

  const g = document.createElementNS(ns, "g");
  g.setAttribute("opacity", opacity.toFixed(3));

  // Draw black outline layer first so it never overlaps inner color
  if (outlineW > 0) {
    for (const r of rects) {
      const bg = document.createElementNS(ns, "rect");
      bg.setAttribute("x", String(r.x - outlineW));
      bg.setAttribute("y", String(r.y - outlineW));
      bg.setAttribute("width", String(r.w + outlineW * 2));
      bg.setAttribute("height", String(r.h + outlineW * 2));
      bg.setAttribute("fill", "#000000");
      g.appendChild(bg);
    }
  }

  for (const r of rects) {
    const fg = document.createElementNS(ns, "rect");
    fg.setAttribute("x", String(r.x));
    fg.setAttribute("y", String(r.y));
    fg.setAttribute("width", String(r.w));
    fg.setAttribute("height", String(r.h));
    fg.setAttribute("fill", cfg.color);
    g.appendChild(fg);
  }

  svg.appendChild(g);
}

export interface CrosshairEditorHandle {
  sync(cfg: CrosshairConfig, lang: Lang): void;
}

export function mountCrosshairEditor(
  container: HTMLElement,
  initial: CrosshairConfig,
  lang: Lang,
  onChange: (cfg: CrosshairConfig) => void,
): CrosshairEditorHandle {
  let state: CrosshairConfig = { ...initial };
  let curLang: Lang = lang;
  let previewBg: "dust" | "dark" | "sky" = "dust";

  container.innerHTML = `
    <div class="xh-editor">
      <div class="xh-preview-box bg-dust">
        <svg class="xh-preview-svg" width="120" height="120" viewBox="-60 -60 120 120"></svg>
        <div class="xh-bg-switch">
          <button type="button" class="xh-bg-btn active" data-bg="dust">沙城</button>
          <button type="button" class="xh-bg-btn" data-bg="dark">暗室</button>
          <button type="button" class="xh-bg-btn" data-bg="sky">天空</button>
        </div>
        <span class="xh-preview-tag">CS2 实时预览</span>
      </div>

      <div class="xh-presets"></div>

      <div class="xh-mode-row">
        <label class="xh-mode-opt">
          <input type="radio" name="xh-mode-${Math.random().toString(36).slice(2, 7)}" value="cs2" />
          <span class="xh-lbl-mode-cs2">CS2 现代准星（高清自定义，推荐）</span>
        </label>
        <label class="xh-mode-opt">
          <input type="radio" value="native" />
          <span class="xh-lbl-mode-native">CS 1.6 原生准星</span>
        </label>
      </div>

      <div class="xh-cs2-controls">
        <div class="xh-toggles">
          <label><input type="checkbox" data-k="dot" /> <span class="xh-lbl-dot">中心点</span></label>
          <label><input type="checkbox" data-k="tStyle" /> <span class="xh-lbl-t">T 形准星</span></label>
          <label><input type="checkbox" data-k="outline" /> <span class="xh-lbl-outline">外描边</span></label>
        </div>

        <div class="xh-sliders">
          <label class="xh-slider">
            <span><em class="xh-lbl-len">长度</em> <b data-v="length">3.0</b></span>
            <input type="range" data-k="length" min="0" max="12" step="0.5" />
          </label>
          <label class="xh-slider">
            <span><em class="xh-lbl-thick">粗细</em> <b data-v="thickness">1.0</b></span>
            <input type="range" data-k="thickness" min="0.5" max="6" step="0.5" />
          </label>
          <label class="xh-slider">
            <span><em class="xh-lbl-gap">间隙</em> <b data-v="gap">-1.0</b></span>
            <input type="range" data-k="gap" min="-5" max="10" step="0.5" />
          </label>
          <label class="xh-slider">
            <span><em class="xh-lbl-outw">描边粗细</em> <b data-v="outlineThickness">1.0</b></span>
            <input type="range" data-k="outlineThickness" min="0.5" max="3" step="0.5" />
          </label>
          <label class="xh-slider">
            <span><em class="xh-lbl-alpha">透明度</em> <b data-v="alpha">240</b></span>
            <input type="range" data-k="alpha" min="50" max="255" step="5" />
          </label>
        </div>
      </div>

      <div class="xh-native-controls" hidden>
        <div class="form-row-2">
          <label class="field">
            <span class="xh-lbl-nsize">原生尺寸</span>
            <select data-k="nativeSize">
              <option value="auto">Auto</option>
              <option value="small">Small (小)</option>
              <option value="medium">Medium (中)</option>
              <option value="large">Large (大)</option>
            </select>
          </label>
          <div class="xh-toggles" style="align-self:end;">
            <label><input type="checkbox" data-k="nativeDynamic" /> <span class="xh-lbl-ndyn">动态扩散</span></label>
            <label><input type="checkbox" data-k="nativeTranslucent" /> <span class="xh-lbl-ntrans">半透明</span></label>
          </div>
        </div>
      </div>

      <div class="xh-color-row">
        <span class="xh-lbl-color">准星颜色</span>
        <div class="xh-swatches"></div>
        <input type="color" class="xh-color-picker" title="自定义颜色" />
      </div>

      <div class="xh-io-row">
        <input type="text" class="xh-code-input" placeholder="粘贴 CS2 控制台准星参数，如 cl_crosshairsize 2; cl_crosshairgap -2..." />
        <button type="button" class="btn btn-secondary btn-xs xh-btn-import">导入</button>
        <button type="button" class="btn btn-ghost btn-xs xh-btn-copy">复制参数</button>
      </div>
    </div>
  `;

  // Ensure radio pair shares same name
  const radios = container.querySelectorAll<HTMLInputElement>('input[type="radio"]');
  const radioName = radios[0].name;
  radios[1].name = radioName;

  const previewBox = container.querySelector<HTMLDivElement>(".xh-preview-box")!;
  const previewSvg = container.querySelector<SVGSVGElement>(".xh-preview-svg")!;
  const presetsWrap = container.querySelector<HTMLDivElement>(".xh-presets")!;
  const cs2Controls = container.querySelector<HTMLDivElement>(".xh-cs2-controls")!;
  const nativeControls = container.querySelector<HTMLDivElement>(".xh-native-controls")!;
  const swatchesWrap = container.querySelector<HTMLDivElement>(".xh-swatches")!;
  const colorPicker = container.querySelector<HTMLInputElement>(".xh-color-picker")!;
  const codeInput = container.querySelector<HTMLInputElement>(".xh-code-input")!;
  const btnImport = container.querySelector<HTMLButtonElement>(".xh-btn-import")!;
  const btnCopy = container.querySelector<HTMLButtonElement>(".xh-btn-copy")!;

  // Build preset buttons
  for (const preset of CROSSHAIR_PRESETS) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn btn-secondary btn-xs xh-preset-btn";
    b.dataset.presetId = preset.id;
    b.textContent = curLang === "en" ? preset.labelEn : preset.labelZh;
    b.addEventListener("click", () => {
      state = { ...state, ...preset.config };
      emit();
    });
    presetsWrap.appendChild(b);
  }

  // Build color swatches
  for (const c of QUICK_COLORS) {
    const sw = document.createElement("button");
    sw.type = "button";
    sw.className = "xh-swatch";
    sw.style.background = c.hex;
    sw.title = c.name;
    sw.dataset.hex = c.hex;
    sw.addEventListener("click", () => {
      state = { ...state, color: c.hex };
      emit();
    });
    swatchesWrap.appendChild(sw);
  }

  // Preview background switcher
  container.querySelectorAll<HTMLButtonElement>(".xh-bg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      previewBg = (btn.dataset.bg as "dust" | "dark" | "sky") || "dust";
      previewBox.classList.remove("bg-dust", "bg-dark", "bg-sky");
      previewBox.classList.add(`bg-${previewBg}`);
      container.querySelectorAll<HTMLButtonElement>(".xh-bg-btn").forEach((b) =>
        b.classList.toggle("active", b === btn),
      );
    });
  });

  function emit(): void {
    render();
    onChange({ ...state });
  }

  radios.forEach((r) => {
    r.addEventListener("change", () => {
      if (!r.checked) return;
      state = { ...state, mode: r.value as CrosshairMode };
      emit();
    });
  });

  container.querySelectorAll<HTMLInputElement>('input[type="checkbox"][data-k]').forEach((cb) => {
    cb.addEventListener("change", () => {
      const k = cb.dataset.k as keyof CrosshairConfig;
      state = { ...state, [k]: cb.checked };
      emit();
    });
  });

  container.querySelectorAll<HTMLInputElement>('input[type="range"][data-k]').forEach((rng) => {
    rng.addEventListener("input", () => {
      const k = rng.dataset.k as keyof CrosshairConfig;
      state = { ...state, [k]: Number(rng.value) };
      emit();
    });
  });

  const nativeSizeSel = container.querySelector<HTMLSelectElement>('select[data-k="nativeSize"]')!;
  nativeSizeSel.addEventListener("change", () => {
    state = { ...state, nativeSize: nativeSizeSel.value as NativeCrosshairSize };
    emit();
  });

  colorPicker.addEventListener("input", () => {
    state = { ...state, color: colorPicker.value };
    emit();
  });

  btnImport.addEventListener("click", () => {
    const parsed = importCrosshairConsoleCommands(codeInput.value, state);
    if (!parsed) {
      codeInput.placeholder = curLang === "en" ? "Invalid crosshair commands!" : "未识别到有效的 CS2 准星参数！";
      return;
    }
    state = parsed;
    codeInput.value = "";
    emit();
  });

  btnCopy.addEventListener("click", () => {
    const cmd = exportCrosshairConsoleCommands(state);
    navigator.clipboard?.writeText(cmd).then(
      () => {
        const orig = btnCopy.textContent;
        btnCopy.textContent = curLang === "en" ? "Copied!" : "已复制!";
        setTimeout(() => (btnCopy.textContent = orig), 1400);
      },
      () => {
        codeInput.value = cmd;
        codeInput.select();
      },
    );
  });

  function applyLabels(): void {
    const en = curLang === "en";
    const set = (sel: string, zhText: string, enText: string) => {
      const el = container.querySelector(sel);
      if (el) el.textContent = en ? enText : zhText;
    };
    set(".xh-preview-tag", "CS2 实时预览", "CS2 Live Preview");
    set(".xh-lbl-mode-cs2", "CS2 现代准星（高清自定义，推荐）", "CS2 Modern Crosshair (Recommended)");
    set(".xh-lbl-mode-native", "CS 1.6 原生准星", "CS 1.6 Native Crosshair");
    set(".xh-lbl-dot", "中心点", "Center Dot");
    set(".xh-lbl-t", "T 形准星", "T-Style");
    set(".xh-lbl-outline", "黑色描边", "Outline");
    set(".xh-lbl-len", "长度", "Length");
    set(".xh-lbl-thick", "粗细", "Thickness");
    set(".xh-lbl-gap", "间隙", "Gap");
    set(".xh-lbl-outw", "描边粗细", "Outline Width");
    set(".xh-lbl-alpha", "透明度", "Alpha");
    set(".xh-lbl-nsize", "原生尺寸", "Native Size");
    set(".xh-lbl-ndyn", "动态扩散", "Dynamic");
    set(".xh-lbl-ntrans", "半透明", "Translucent");
    set(".xh-lbl-color", "准星颜色", "Color");
    set(".xh-btn-import", "导入", "Import");
    set(".xh-btn-copy", "复制参数", "Copy");
    codeInput.placeholder = en
      ? "Paste CS2 crosshair commands, e.g. cl_crosshairsize 2; cl_crosshairgap -2"
      : "粘贴 CS2 控制台准星参数，如 cl_crosshairsize 2; cl_crosshairgap -2";

    presetsWrap.querySelectorAll<HTMLButtonElement>(".xh-preset-btn").forEach((b) => {
      const p = CROSSHAIR_PRESETS.find((x) => x.id === b.dataset.presetId);
      if (p) b.textContent = en ? p.labelEn : p.labelZh;
    });
  }

  function render(): void {
    radios.forEach((r) => {
      r.checked = r.value === state.mode;
    });
    cs2Controls.hidden = state.mode !== "cs2";
    nativeControls.hidden = state.mode !== "native";

    container.querySelectorAll<HTMLInputElement>('input[type="checkbox"][data-k]').forEach((cb) => {
      const k = cb.dataset.k as keyof CrosshairConfig;
      cb.checked = Boolean(state[k]);
    });
    container.querySelectorAll<HTMLInputElement>('input[type="range"][data-k]').forEach((rng) => {
      const k = rng.dataset.k as keyof CrosshairConfig;
      rng.value = String(state[k]);
      const valEl = container.querySelector<HTMLElement>(`b[data-v="${k}"]`);
      if (valEl) {
        valEl.textContent = k === "alpha" ? String(state[k]) : Number(state[k]).toFixed(1);
      }
    });

    nativeSizeSel.value = state.nativeSize;
    colorPicker.value = state.color;
    swatchesWrap.querySelectorAll<HTMLButtonElement>(".xh-swatch").forEach((sw) => {
      sw.classList.toggle("active", sw.dataset.hex?.toLowerCase() === state.color.toLowerCase());
    });

    renderCrosshairSvg(previewSvg, state);
  }

  applyLabels();
  render();

  return {
    sync(cfg: CrosshairConfig, nextLang: Lang) {
      state = { ...cfg };
      if (curLang !== nextLang) {
        curLang = nextLang;
        applyLabels();
      }
      render();
    },
  };
}
