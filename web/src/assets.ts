import JSZip from "jszip";

export interface AssetSource {
  kind: "zip" | "files";
  label: string;
  sizeBytes: number;
  zipData?: ArrayBuffer;
  files?: Array<{ path: string; file: File }>;
}

const DB_NAME = "cs16-web-cache";
const STORE_NAME = "assets";
const CACHE_KEY = "valve-zip";

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadCachedZip(): Promise<ArrayBuffer | null> {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(CACHE_KEY);
      req.onsuccess = () => resolve((req.result as ArrayBuffer | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function saveCachedZip(data: ArrayBuffer): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const req = tx.objectStore(STORE_NAME).put(data, CACHE_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Ignore quota errors on restricted browsers
  }
}

export async function clearCachedZip(): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const req = tx.objectStore(STORE_NAME).delete(CACHE_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // ignore
  }
}

export async function fetchZipWithProgress(
  url: string,
  onProgress: (ratio: number, text: string) => void,
): Promise<ArrayBuffer> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: ${url}`);
  }
  const total = Number(res.headers.get("content-length") || 0);
  if (!res.body) {
    const buf = await res.arrayBuffer();
    onProgress(1, `已下载 ${(buf.byteLength / 1048576).toFixed(1)} MB`);
    return buf;
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      received += value.byteLength;
      if (total > 0) {
        onProgress(
          received / total,
          `下载中 ${(received / 1048576).toFixed(1)} / ${(total / 1048576).toFixed(1)} MB`,
        );
      } else {
        onProgress(0.5, `已下载 ${(received / 1048576).toFixed(1)} MB...`);
      }
    }
  }

  const out = new Uint8Array(received);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out.buffer;
}

export async function probeUrlExists(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { method: "HEAD" });
    return res.ok;
  } catch {
    return false;
  }
}

function normalizeGamePath(raw: string): string | null {
  const clean = raw.replace(/\\/g, "/").replace(/^\/+/, "");
  const parts = clean.split("/").filter(Boolean);
  const idx = parts.findIndex((p) => {
    const low = p.toLowerCase();
    return low === "valve" || low === "cstrike";
  });
  if (idx === -1) return null;
  const sub = parts.slice(idx);
  if (sub.length < 2) return null;
  sub[0] = sub[0].toLowerCase();
  return sub.join("/");
}

export function extractPickedFiles(fileList: FileList): Array<{ path: string; file: File }> {
  const out: Array<{ path: string; file: File }> = [];
  for (let i = 0; i < fileList.length; i++) {
    const file = fileList[i];
    const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
    const norm = normalizeGamePath(rel);
    if (norm) out.push({ path: norm, file });
  }
  return out;
}

function ensureDir(fs: EmscriptenFS, fullPath: string): void {
  const dir = fullPath.split("/").slice(0, -1).join("/");
  if (!dir) return;
  const segments = dir.split("/").filter(Boolean);
  let cur = "";
  for (const seg of segments) {
    cur += "/" + seg;
    try {
      fs.mkdir(cur);
    } catch {
      // already exists
    }
  }
}

export interface EmscriptenFS {
  mkdir(path: string): void;
  writeFile(path: string, data: Uint8Array): void;
}

export async function mountAssetsToFS(
  fs: EmscriptenFS,
  root: string,
  source: AssetSource,
  onProgress: (ratio: number, text: string) => void,
): Promise<{ fileCount: number; hasValve: boolean; hasCstrike: boolean }> {
  let hasValve = false;
  let hasCstrike = false;
  let fileCount = 0;

  ensureDir(fs, `${root}/valve/.keep`);
  ensureDir(fs, `${root}/cstrike/.keep`);

  if (source.kind === "zip" && source.zipData) {
    onProgress(0.05, "正在解析 valve.zip 目录...");
    const zip = await JSZip.loadAsync(source.zipData);
    const entries: Array<{ norm: string; entry: JSZip.JSZipObject }> = [];
    zip.forEach((relPath, entry) => {
      if (entry.dir) return;
      const norm = normalizeGamePath(relPath);
      if (!norm) return;
      if (norm.startsWith("valve/")) hasValve = true;
      if (norm.startsWith("cstrike/")) hasCstrike = true;
      entries.push({ norm, entry });
    });

    if (!hasValve || !hasCstrike) {
      throw new Error("valve.zip 中必须同时包含 valve/ 与 cstrike/ 文件夹");
    }

    const total = entries.length;
    for (let i = 0; i < total; i++) {
      const { norm, entry } = entries[i];
      const data = await entry.async("uint8array");
      const target = `${root}/${norm}`;
      ensureDir(fs, target);
      fs.writeFile(target, data);
      fileCount += 1;
      if (i % 50 === 0 || i === total - 1) {
        onProgress((i + 1) / total, `正在解压资源 ${i + 1} / ${total}`);
        await new Promise((r) => setTimeout(r, 0));
      }
    }
  } else if (source.kind === "files" && source.files) {
    const total = source.files.length;
    for (let i = 0; i < total; i++) {
      const item = source.files[i];
      if (item.path.startsWith("valve/")) hasValve = true;
      if (item.path.startsWith("cstrike/")) hasCstrike = true;
      const buf = new Uint8Array(await item.file.arrayBuffer());
      const target = `${root}/${item.path}`;
      ensureDir(fs, target);
      fs.writeFile(target, buf);
      fileCount += 1;
      if (i % 40 === 0 || i === total - 1) {
        onProgress((i + 1) / total, `正在导入资源 ${i + 1} / ${total}`);
        await new Promise((r) => setTimeout(r, 0));
      }
    }
    if (!hasValve || !hasCstrike) {
      throw new Error("所选目录中必须同时包含 valve/ 与 cstrike/ 文件夹");
    }
  } else {
    throw new Error("未选择有效的游戏资源");
  }

  return { fileCount, hasValve, hasCstrike };
}
