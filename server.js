'use strict';
/**
 * 同花顺热榜 · 24h 无人值守记录服务（零依赖，零费用）
 *
 * 作用：
 *  1) 托管复盘工具网页（解决 file:// 跨域拦截，无需额外静态服务器）
 *  2) 后台每小时整点自动抓取「热股榜 + 行情快照」，落盘保存，页面关掉也照常记录
 *  3) 提供表格提取入口：/api/export.xlsx（多工作表 Excel，每条记录一个 Sheet）
 *
 * 运行：node server.js   （默认 http://127.0.0.1:8790）
 */

const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const dgram = require('dgram');
const crypto = require('crypto');
const { execFileSync, execFile, spawn } = require('child_process');
const { buildWorkbook } = require('./lib/xlsx');
const limitPool = require('./lib/limit-pool');
const concepts = require('./lib/concepts');
const marketData = require('./lib/market');
const minuteImport = require('./lib/minute-import');
const minuteArchive = require('./lib/minute-archive');
minuteImport.setOnFinish((st) => {
  if (st && st.summary) {
    const s = st.summary;
    log(`📥 历史分时导入结束：写入 ${s.written}、新增跳过 ${s.skipped}${s.upToDate ? `、已最新 ${s.upToDate}` : ''}、错误 ${s.errors}（${s.firstDate || '-'}~${s.lastDate || '-'}，${s.elapsed}s）`);
    try { recordMinuteAutoFinish(st); } catch (e) { log('⚠️ 自动导入落账异常：' + e.message); }
    // 导入完按保留策略自动归档超期日文件（失败不影响导入结果）
    try { maybeAutoArchiveMinutes(); } catch (e) { log('⚠️ 自动归档调度异常：' + e.message); }
  }
});

const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
// FUYAO_DATA_DIR 仅供自动化测试/临时实例隔离数据目录用；正式运行不设置即用默认 data
const DATA_DIR = process.env.FUYAO_DATA_DIR ? path.resolve(process.env.FUYAO_DATA_DIR) : path.join(ROOT, 'data');
const RECORDS_DIR = path.join(DATA_DIR, 'records');
const LIMIT_DIR = path.join(DATA_DIR, 'limit');
const LIMIT_HOURLY_DIR = path.join(DATA_DIR, 'limit-hourly');
const LIMIT_FALLBACK_DIR = path.join(DATA_DIR, 'limit-fallback');
const PLAN_DIR = path.join(DATA_DIR, 'plan');
const AUTO_REVIEW_DIR = path.join(DATA_DIR, 'auto-review');
const CONFIG_FILE = path.join(DATA_DIR, 'config.json');
const LOG_FILE = path.join(DATA_DIR, 'server.log');
const PORT_FILE = path.join(DATA_DIR, 'port.txt');

const FUYAO_BASE = 'https://fuyao.aicubes.cn';
const API_HOT = '/api/a-share/special-data/hot-stock-list';
const API_HOT_HISTORY = '/api/a-share/special-data/hot-stock-list-history';
const API_SNAP = '/api/a-share/prices/snapshot';
const API_HIST_PRICES = '/api/a-share/prices/historical';
/* 日 K 短缓存：同一只票 60 秒内反复打开（上一名/下一名、切回弹窗）不重复打上游；
   只缓存成功且有数据的响应，失败不缓存 */
const klineCache = new Map();
/* 历史热榜按日期缓存：同一天的历史数据不会变，翻回去不重复打上游 */
const hotHistoryCache = new Map();
const hotHistoryPending = new Map();

/* 东财人气榜（公开接口，不耗扶摇 Key）：只给 代码+名次+变化，名称/价格需另补 */
const EM_HOT_URL = 'https://emappdata.eastmoney.com/stockrank/getAllCurrentList';
const EM_HOT_BODY = JSON.stringify({
  appId: 'appId01',
  globalId: '786e4c21-70dc-435a-93bb-38',
  marketType: '',
  pageNo: 1,
  pageSize: 100,
});
/* 腾讯批量行情：给东财独有的股票补名称/现价/涨幅（返回 GBK，需按 gbk 解码） */
const TX_QUOTE_URL = 'https://qt.gtimg.cn/q=';

// 版本号单一来源：读 public\version.js 里的 version 字段。
// 以前这里和页面各写一份，发版时总有一边漏改（曾出现服务报 13.6.6、页面已是 13.7.7）。
// 读不到时退回旧常量，保证服务仍能启动。
const VERSION = (() => {
  try {
    const src = require('node:fs').readFileSync(require('node:path').join(__dirname, 'public', 'version.js'), 'utf8');
    const m = src.match(/version\s*:\s*['"]([0-9][^'"]*)['"]/);
    if (m && m[1]) return m[1];
  } catch (_) { /* 文件缺失/权限异常时静默退回 */ }
  return '13.6.6';
})();
// AI 投研集成：外部 Python 数据模块（subagent 产出 stock_api.py）
const AI_PYTHON = 'C:\\Users\\m\\.dsh\\dsh-runtimes\\dsh-primary-runtime\\dependencies\\python\\python.exe';
const AI_TOOLS_SCRIPT = 'C:\\Users\\m\\.dsh-qqbot\\workspace\\ai-skills\\stock_api.py';
const DEFAULT_PORT = 8790;
const MAX_PORT_TRIES = 8;
const SHEET_HEADER = ['排名', '东财', '股票代码', '股票名称', '现价', '当时涨幅(%)', '热度', '概念(涨停原因)', '交易所', '抓取时间'];
const SHEET_WIDTHS = [6, 6, 10, 12, 9, 11, 10, 34, 6, 18];

/* ------------------------------------------------------------------ */
/* 基础工具                                                            */
/* ------------------------------------------------------------------ */

fs.mkdirSync(RECORDS_DIR, { recursive: true });
fs.mkdirSync(LIMIT_DIR, { recursive: true });
fs.mkdirSync(LIMIT_HOURLY_DIR, { recursive: true });
fs.mkdirSync(PLAN_DIR, { recursive: true });
fs.mkdirSync(AUTO_REVIEW_DIR, { recursive: true });

function pad(n) {
  return String(n).padStart(2, '0');
}
function dateKey(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function hourKey(d) {
  return `${dateKey(d)}_${pad(d.getHours())}`;
}
function timeStr(d) {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function nowIso() {
  const d = new Date();
  return `${dateKey(d)} ${timeStr(d)}:${pad(d.getSeconds())}`;
}

function log(...args) {
  const line = `[${nowIso()}] ${args.join(' ')}`;
  console.log(line);
  try {
    if (fs.existsSync(LOG_FILE) && fs.statSync(LOG_FILE).size > 2 * 1024 * 1024) {
      fs.renameSync(LOG_FILE, `${LOG_FILE}.1`);
    }
    fs.appendFileSync(LOG_FILE, line + '\n');
  } catch (_) {}
}

function loadConfig() {
  try {
    return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
  } catch (_) {
    return {};
  }
}

let cfg = Object.assign(
  {
    apiKey: '',
    period: 'hour',
    limit: 100,
    host: '127.0.0.1',
    port: DEFAULT_PORT,
    autoCatchUp: false, // 自动补抓：默认关闭，由用户自行开启
    autoCapture: true,  // 自动记录总开关：关闭后调度器暂停整点抓取（手动「立即抓取」不受影响）
    minuteAuto: false,  // 每日自动导入通达信 1 分钟线：默认关闭，设置页开关控制
    minutePath: '',
    minuteAutoLastDate: '', // 最近一次自动导入完成时 vipdoc 的最新交易日（YYYYMMDD）
    minuteAutoLastAt: 0,
    minuteAutoLastWritten: 0,
    minuteAutoLastUpToDate: 0,
    minuteAutoLastError: '',
    minuteKeepDays: 60,      // 历史分时保留策略：近 N 个交易日保留 1 分钟明细，更早的按月归档（用户自定义，无上限）
    minuteArchiveAuto: true, // 导入结束后自动归档超期分时
    backupKeepDays: 500,     // 每日备份保留份数/天数（用户自定义，无上限）
  },
  loadConfig()
);

// 环境变量 FUYAO_PORT 可临时指定端口（调试用；端口一致时不写盘，不污染正式配置）
if (process.env.FUYAO_PORT) {
  const p0 = parseInt(process.env.FUYAO_PORT, 10);
  if (Number.isFinite(p0) && p0 > 0) cfg.port = p0;
}

function saveConfig(patch) {
  cfg = Object.assign({}, cfg, patch);
  const tmp = CONFIG_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(cfg, null, 2), 'utf8');
  try {
    fs.chmodSync(tmp, 0o600);
  } catch (_) {}
  fs.renameSync(tmp, CONFIG_FILE);
}

function keyHint(key) {
  if (!key) return '';
  if (key.length <= 12) return key.slice(0, 3) + '***';
  return `${key.slice(0, 6)}…${key.slice(-4)}`;
}

/* ------------------------------------------------------------------ */
/* 原子笔记（vivo 办公套件）                                            */
/* ------------------------------------------------------------------ */

const NOTES_CONF_CANDIDATES = [
  process.env.NOTES_CLI_CONF,
  path.join(process.env.USERPROFILE || '', '.notes-cli.conf'),
  'C:\\Users\\m\\.notes-cli.conf',
  path.join(os.homedir(), '.notes-cli.conf'),
].filter(Boolean);

function readNotesConf() {
  let token = process.env.NOTES_TOKEN || '';
  let port = process.env.NOTES_PORT || '';
  for (const fp of NOTES_CONF_CANDIDATES) {
    try {
      const raw = fs.readFileSync(fp, 'utf8');
      raw.split(/\r?\n/).forEach((line) => {
        const i = line.indexOf('=');
        if (i <= 0) return;
        const k = line.slice(0, i).trim();
        const v = line.slice(i + 1).trim();
        if (k === 'NOTES_TOKEN' && !token) token = v;
        if (k === 'NOTES_PORT' && !port) port = v;
      });
    } catch (_) { /* 换下一个候选路径 */ }
  }
  return { token, port: port || '9200' };
}

/* 端口自动发现：办公套件的 HTTP 服务常在 9200–9700 之间漂移，
   之前写死 9200，服务换端口后整页就只剩 "fetch failed"。 */
const NOTES_PORT_MIN = 9200;
const NOTES_PORT_MAX = 9700;
let notesPortState = { port: '', at: 0, checked: 0 };

async function probeNotesPort(port, timeout = 320) {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/health`, {
      signal: AbortSignal.timeout(timeout),
    });
    await res.text().catch(() => '');
    // 401/403 也说明服务在，只是 Token 不对
    return res.ok || res.status === 401 || res.status === 403;
  } catch (_) {
    return false;
  }
}

async function scanNotesPorts() {
  const ports = [];
  for (let p = NOTES_PORT_MIN; p <= NOTES_PORT_MAX; p++) ports.push(p);
  let cursor = 0;
  let hit = '';
  const worker = async () => {
    while (!hit) {
      const i = cursor++;
      if (i >= ports.length) return;
      if (await probeNotesPort(ports[i])) { hit = ports[i]; return; }
    }
  };
  await Promise.all(Array.from({ length: 24 }, worker));
  return hit;
}

async function resolveNotesPort(force) {
  const now = Date.now();
  if (!force && notesPortState.port && now - notesPortState.at < 30000) return notesPortState.port;
  if (!force && !notesPortState.port && now - notesPortState.checked < 8000) return '';
  const { port: confPort } = readNotesConf();
  let port = '';
  if (confPort && (await probeNotesPort(confPort))) port = confPort;
  if (!port) port = await scanNotesPorts();
  notesPortState = { port: String(port || ''), at: now, checked: now };
  return notesPortState.port;
}

function notesOfflineError(reason) {
  const err = new Error(reason || '原子笔记服务未启动');
  err.code = 'NOTES_OFFLINE';
  return err;
}

async function notesApi(pathname, options = {}) {
  const { token } = readNotesConf();
  const port = await resolveNotesPort(options.forcePort);
  if (!port) throw notesOfflineError('原子笔记服务未启动（9200–9700 未监听）');
  if (!token) throw new Error('未配置原子笔记 Token（先运行 notes config --token=...）');
  const headers = { Authorization: `Bearer ${token}` };
  let body;
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }
  const res = await fetch(`http://127.0.0.1:${port}/third-party${pathname}`, {
    method: options.method || 'GET',
    headers,
    body,
    signal: AbortSignal.timeout(options.timeout || 8000),
  });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch (_) { data = { raw: text }; }
  if (!res.ok) {
    const msg = (data && data.error && (data.error.message || data.error.code)) || text.slice(0, 200);
    throw new Error(`原子笔记 ${res.status}: ${msg}`);
  }
  return data;
}

async function notesHealth() {
  const port = await resolveNotesPort();
  if (!port) {
    return { ok: false, offline: true, port: '', detail: '原子笔记服务未启动（9200–9700 未监听）' };
  }
  try {
    const res = await fetch(`http://127.0.0.1:${port}/health`, {
      signal: AbortSignal.timeout(3000),
    });
    const text = await res.text();
    return { ok: res.ok, port, detail: text.slice(0, 200) };
  } catch (e) {
    notesPortState = { port: '', at: 0, checked: 0 };
    return { ok: false, offline: true, port, detail: '探测到端口但连接失败：' + (e.message || e) };
  }
}

/* ------------------------------------------------------------------ */
/* 本地笔记库直读：办公套件把笔记存在 SQLite 里，服务没起也能读        */
/* ------------------------------------------------------------------ */

const NOTES_DB_CANDIDATES = [
  process.env.NOTES_DB,
  path.join(process.env.APPDATA || '', 'pcsuite', 'database', 'NoteSync.db'),
  'C:\\Users\\m\\AppData\\Roaming\\pcsuite\\database\\NoteSync.db',
].filter(Boolean);

const NOTES_DB_SNAPSHOT = path.join(DATA_DIR, 'notes-db-snapshot.db');
let notesDbCache = { notes: [], at: 0, src: '' };

function findNotesDb() {
  for (const p of NOTES_DB_CANDIDATES) {
    try { if (p && fs.statSync(p).isFile()) return p; } catch (_) {}
  }
  return '';
}

function openNotesDb(src) {
  // 复制一份快照再读：套件在写的时候直接开会锁库
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.copyFileSync(src, NOTES_DB_SNAPSHOT);
  } catch (e) {
    throw new Error('笔记库复制失败：' + (e.message || e));
  }
  const { DatabaseSync } = require('node:sqlite');
  return new DatabaseSync(NOTES_DB_SNAPSHOT, { readOnly: true });
}

function cleanNoteHtml(html) {
  return String(html || '')
    .replace(/<vnote-image[^>]*>/gi, '')
    .replace(/<\/?vnote-[^>]*>/gi, '')
    .replace(/<p[^>]*>\s*<\/p>/gi, '');
}

/* ---- 笔记里的图片 ----
   原子笔记的正文只有 <vnote-image filename="xxx.jpg"> 占位，真图存在
   %缓存%/pcsuite/Note/Resource/<资源guid>/ 目录下：一个空的 resourceKey 标记文件、
   一张原图、一张 thumb_ 开头的缩略图。这里把占位换成可显示的 <img>。 */
const NOTE_IMG_MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp' };
const noteImgCache = new Map(); // 文件路径 -> { at, mtime, buf }

function noteImgFile(dir, name, key) {
  if (!dir) return '';
  const IMG_RE = /\.(jpe?g|png|gif|webp|bmp)$/i;
  const usable = (p) => {
    try { const st = fs.statSync(p); return st.isFile() && st.size > 1024 ? p : ''; } catch (_) { return ''; }
  };
  const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch (_) { return false; } };

  // 套件有两种落盘方式：<资源guid>/图片 或 <资源guid>/<resourceKey>/图片，先按精确文件名找
  if (name) {
    const p0 = usable(path.join(dir, name));
    if (p0) return p0;
    try {
      for (const g of fs.readdirSync(dir)) {
        const gd = path.join(dir, g);
        if (!isDir(gd)) continue;
        const p = usable(path.join(gd, name));
        if (p) return p;
      }
    } catch (_) {}
  }
  // 名字对不上：在目录和子目录里挑第一张图（跳过 1 字节标记文件和缩略图）
  const scan = (base) => {
    try {
      const files = fs.readdirSync(base);
      const img = files.find((f) => !/^thumb_/i.test(f) && IMG_RE.test(f));
      if (img) { const p = usable(path.join(base, img)); if (p) return p; }
      const thumb = files.find((f) => /^thumb_/i.test(f));
      if (thumb) { const p = usable(path.join(base, thumb)); if (p) return p; }
    } catch (_) {}
    return '';
  };
  const hit = scan(dir);
  if (hit) return hit;
  if (key && isDir(path.join(dir, key))) return scan(path.join(dir, key));
  try {
    for (const g of fs.readdirSync(dir)) {
      const gd = path.join(dir, g);
      if (!isDir(gd)) continue;
      const p = scan(gd);
      if (p) return p;
    }
  } catch (_) {}
  return '';
}

function noteImgBuffer(file) {
  try {
    const st = fs.statSync(file);
    const hit = noteImgCache.get(file);
    if (hit && hit.mtime === st.mtimeMs) return hit.buf;
    const buf = fs.readFileSync(file);
    if (noteImgCache.size > 60) noteImgCache.clear();
    noteImgCache.set(file, { mtime: st.mtimeMs, buf });
    return buf;
  } catch (_) {
    return null;
  }
}

function noteImgDataUrl(file) {
  const buf = noteImgBuffer(file);
  if (!buf) return '';
  const ext = String(path.extname(file) || '').replace('.', '').toLowerCase();
  const mime = NOTE_IMG_MIME[ext] || 'image/jpeg';
  return `data:${mime};base64,${buf.toString('base64')}`;
}

/** 把 <vnote-image filename="…"> 换成带序号的 <img data-vnote="k">，真图等打开时再读 */
function markNoteImages(html, resList) {
  const byName = new Map();
  for (const r of resList || []) byName.set(String(r.name || ''), r);
  const files = [];
  const out = String(html || '').replace(/<vnote-image([^>]*)>(?:\s*<\/vnote-image>)?/gi, (m, attrs) => {
    const fn = (/\bfilename\s*=\s*"([^"]*)"/i.exec(attrs) || [])[1] || '';
    const r = byName.get(fn) || (resList && resList[0]);
    const file = r ? noteImgFile(r.dir, fn || r.name, r.key) : '';
    if (!file) return '';
    files.push({ file, name: fn });
    return `<img data-vnote="${files.length - 1}" alt="">`;
  });
  return { html: out, imgs: files };
}

/** 打开笔记时把占位图换成 data URI（PC / App 里都不用再发一次请求） */
function expandNoteImages(html, imgs) {
  return String(html || '').replace(/<img[^>]*data-vnote="(\d+)"[^>]*>/gi, (m, i) => {
    const it = imgs && imgs[Number(i)];
    if (!it) return '';
    let file = it.file;
    // 超过 6MB 的原图走缩略图，避免一条笔记把页面撑爆
    try {
      if (fs.statSync(file).size > 6 * 1024 * 1024) {
        const dir = path.dirname(file);
        const name = path.basename(file);
        const thumb = path.join(dir, 'thumb_' + name + '.jpeg');
        if (fs.existsSync(thumb)) file = thumb;
      }
    } catch (_) {}
    const src = noteImgDataUrl(file);
    if (!src) return '';
    const alt = String(it.name || '').replace(/"/g, '');
    return `<img src="${src}" alt="${alt}" loading="lazy">`;
  });
}

/** 原子笔记 HTTP 返回的正文仍带 <vnote-image filename="…">，图片文件在本地资源目录里，
    用笔记库里同一 id 的图片记录把它们补成可显示的 <img>，手机/电脑都不必再发请求。 */
function hydrateRemoteNote(raw, dbImgs) {
  const list = Array.isArray(dbImgs) ? dbImgs : [];
  const imgs = [];
  const html = String(raw || '').replace(/<vnote-image([^>]*)>(?:\s*<\/vnote-image>)?/gi, (m, attrs) => {
    const fn = (/\bfilename\s*=\s*"([^"]*)"/i.exec(attrs) || [])[1] || '';
    let it = fn ? list.find((x) => String(x && x.name) === fn) : null;
    if (!it && list.length) it = list[imgs.length] || null;
    if (!it || !it.file) {
      imgs.push(null);
      return `<span class="vnote-missing">［图片未同步到本机］</span>`;
    }
    imgs.push({ file: it.file, name: it.name || fn });
    return `<img data-vnote="${imgs.length - 1}" alt="">`;
  });
  return { html, imgs };
}

function fmtLocalTime(ms) {  if (!ms) return '';
  const d = new Date(Number(ms));
  if (Number.isNaN(d.getTime())) return '';
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function readNotesFromDb(force) {
  const now = Date.now();
  if (!force && notesDbCache.at && now - notesDbCache.at < 20000) return notesDbCache;
  const src = findNotesDb();
  if (!src) return { notes: [], at: now, src: '' };
  let db;
  try {
    db = openNotesDb(src);
    const resRows = db.prepare(`
      SELECT noteGuid AS noteId, name, mime, ex1 AS dir, resourceKey AS key
      FROM Resource WHERE deleted <> -1
    `).all();
    const resByNote = new Map();
    for (const r of resRows) {
      const k = String(r.noteId || '');
      if (!k) continue;
      if (!resByNote.has(k)) resByNote.set(k, []);
      resByNote.get(k).push({ name: String(r.name || ''), mime: String(r.mime || ''), dir: String(r.dir || ''), key: String(r.key || '') });
    }
    const rows = db.prepare(`
      SELECT n.guid AS id, n.title AS title, n.contentNote AS content,
             n.updateTime AS updated, n.createTime AS created,
             COALESCE(b.name, '') AS book
      FROM Note n LEFT JOIN NoteBook b ON n.noteBookGuid = b.guid
      WHERE n.deleted <> -1
      ORDER BY n.updateTime DESC
    `).all();
    const notes = rows.map((r) => {
      const marked = markNoteImages(r.content, resByNote.get(String(r.id || '')) || []);
      return {
        id: String(r.id || ''),
        title: String(r.title || '').replace(/<[^>]*>/g, '').trim(),
        content: cleanNoteHtml(marked.html),
        created: fmtLocalTime(r.created),
        updated: fmtLocalTime(r.updated),
        book: String(r.book || ''),
        imgs: marked.imgs,
      };
    });
    notesDbCache = { notes, at: now, src };
    return notesDbCache;
  } catch (e) {
    log('直读笔记库失败：' + (e.message || e));
    return { notes: notesDbCache.notes || [], at: now, src, error: e.message };
  } finally {
    try { if (db) db.close(); } catch (_) {}
  }
}

function dbNoteSummary(n) {
  const plain = String(n.content || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  return {
    id: n.id,
    title: n.title || (plain.slice(0, 18) ? plain.slice(0, 18) : '无标题'),
    folder: n.book || '全部',
    created: n.created,
    updated: n.updated,
    preview: plain.slice(0, 120),
    imgs: (n.imgs || []).length,
  };
}

function notesFromDb(folderName, q) {
  const { notes, src } = readNotesFromDb();
  if (!src) return null;
  let list = notes;
  if (folderName) {
    const scoped = notes.filter((n) => n.book && n.book === folderName);
    if (scoped.length) list = scoped;  // 该文件夹有内容就只看它，否则给全部，免得页面空着
  }
  if (q) {
    const k = q.toLowerCase();
    list = list.filter((n) => (n.title + ' ' + n.content).toLowerCase().includes(k));
  }
  return dropDeleted(list).map(dbNoteSummary);
}

/* ------------------------------------------------------------------ */
/* 本地笔记兜底：原子笔记服务不可用时，笔记页仍然可读可写              */
/* ------------------------------------------------------------------ */

const LOCAL_NOTES_FILE = path.join(DATA_DIR, 'notes-local.json');

/* 已删除笔记清单：原子笔记可能删不掉（服务不支持 DELETE）或者刚刚删完还没同步，
   这里记一份 id，列表和详情一律把它们过滤掉，保证「原子笔记删了，PC 上不会再冒出来」。 */
const DELETED_NOTES_FILE = path.join(DATA_DIR, 'notes-deleted.json');

function readDeletedNotes() {
  try {
    const arr = JSON.parse(fs.readFileSync(DELETED_NOTES_FILE, 'utf8'));
    return Array.isArray(arr) ? arr.filter(Boolean).map(String) : [];
  } catch (_) {
    return [];
  }
}

function writeDeletedNotes(list) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(DELETED_NOTES_FILE, JSON.stringify(list.slice(-800), null, 2), 'utf8');
  } catch (e) {
    log('删除清单写入失败：' + (e.message || e));
  }
}

function markNoteDeleted(id) {
  const key = String(id || '').trim();
  if (!key) return;
  const list = readDeletedNotes();
  if (!list.includes(key)) {
    list.push(key);
    writeDeletedNotes(list);
  }
}

function isNoteDeleted(id) {
  return readDeletedNotes().includes(String(id || ''));
}

function dropDeleted(list) {
  const gone = new Set(readDeletedNotes());
  return gone.size ? list.filter((n) => n && !gone.has(String(n.id || ''))) : list;
}

function readLocalNotes() {
  try {
    const raw = fs.readFileSync(LOCAL_NOTES_FILE, 'utf8');
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch (_) {
    return [];
  }
}

function writeLocalNotes(list) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(LOCAL_NOTES_FILE, JSON.stringify(list, null, 2), 'utf8');
  } catch (e) {
    log('本地笔记写入失败：' + (e.message || e));
  }
}

function localNoteSummary(n) {
  const plain = String(n.content || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  return {
    id: n.id,
    title: String(n.title || '无标题').replace(/<[^>]*>/g, ''),
    folder: 'local',
    created: n.created || '',
    updated: n.updated || '',
    preview: plain.slice(0, 120),
  };
}

function localNotesList(q) {
  let list = readLocalNotes().slice();
  list.sort((a, b) => String(b.updated || '').localeCompare(String(a.updated || '')));
  if (q) {
    const k = q.toLowerCase();
    list = list.filter((n) => (String(n.title || '') + ' ' + String(n.content || '')).toLowerCase().includes(k));
  }
  return dropDeleted(list).map(localNoteSummary);
}

function localNoteSave({ id, title, content }) {
  const list = readLocalNotes();
  const now = new Date().toISOString().slice(0, 19);
  const idx = id ? list.findIndex((n) => n.id === id) : -1;
  if (idx >= 0) {
    const n = list[idx];
    if (title != null && String(title).trim()) n.title = String(title).trim();
    n.content = String(content == null ? n.content : content);
    n.updated = now;
    writeLocalNotes(list);
    return list[idx];
  }
  const note = {
    id: 'local-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    title: String(title || '未命名笔记').trim() || '未命名笔记',
    content: String(content || ''),
    created: now,
    updated: now,
  };
  list.unshift(note);
  writeLocalNotes(list);
  return note;
}

async function findNotesFolder(name) {
  const wanted = String(name || '复盘预案').trim() || '复盘预案';
  const list = await notesApi('/folders');
  return (list.data || []).find((f) => f && f.name === wanted) || null;
}

async function ensureNotesFolder(name) {
  const wanted = String(name || '复盘预案').trim() || '复盘预案';
  const found = await findNotesFolder(wanted);
  if (found) return found;
  const created = await notesApi('/folders', { method: 'POST', body: { name: wanted } });
  if (!created.data || !created.data.id) throw new Error('原子笔记文件夹创建失败');
  return created.data;
}

/** 统一的「新建一条笔记」入口，手动保存和收盘自动复盘都走这里 */
async function createNotesNote(title, content, folderName) {
  const t = String(title || '').trim();
  const c = String(content || '').trim();
  if (!t || !c) throw new Error('title 和 content 不能为空');
  const folder = await ensureNotesFolder(folderName || '复盘预案');
  const created = await notesApi('/notes', {
    method: 'POST',
    body: { title: t, content: c, folder: folder.id },
  });
  const d = created.data || {};
  return {
    id: d.id || '',
    title: d.title || t,
    folderId: folder.id,
    folderName: folder.name,
  };
}

/* ------------------------------------------------------------------ */
/* 收盘自动复盘                                                         */
/* ------------------------------------------------------------------ */

const AUTO_REVIEW_HH = 15;
const AUTO_REVIEW_MM = 30;
const AUTO_REVIEW_WINDOW_END = 23 * 60 + 59; // 15:30~23:59，收盘后开机也能补当天复盘
let autoReviewBusy = false;
let autoReviewLastTry = 0;

function planSnapshotPath(day) {
  return path.join(PLAN_DIR, `${day}.json`);
}
function readPlanSnapshot(day) {
  try {
    const o = JSON.parse(fs.readFileSync(planSnapshotPath(day), 'utf8'));
    return o && o.plan ? o.plan : null;
  } catch (_) {
    return null;
  }
}
function writePlanSnapshot(day, plan) {
  const tmp = planSnapshotPath(day) + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify({ date: day, plan, savedAt: nowIso() }, null, 2));
  fs.renameSync(tmp, planSnapshotPath(day));
}
function autoReviewMarkerPath(day) {
  return path.join(AUTO_REVIEW_DIR, `${day}.json`);
}
function autoReviewDone(day) {
  return fs.existsSync(autoReviewMarkerPath(day));
}
function markAutoReviewDone(day, note) {
  try {
    fs.writeFileSync(autoReviewMarkerPath(day), JSON.stringify({ day, note, at: nowIso() }, null, 2));
  } catch (e) {
    log(`自动复盘标记写入失败：${e.message}`);
  }
}
function escHtml(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}
function fmtPct(v) {
  const n = Number(v);
  return Number.isFinite(n) ? `${n > 0 ? '+' : ''}${n.toFixed(2)}%` : '—';
}

function buildAutoReviewHtml(day, limitSnap, hotRec, plan) {
  const m = (limitSnap && limitSnap.sentiment) || {};
  const rows = (hotRec && hotRec.rows) || [];
  const parts = [];
  parts.push(`<h2>收盘复盘 ${escHtml(day)}</h2>`);
  parts.push(`<p><b>自动归档</b> · ${escHtml(nowIso())} 生成 · 数据源：同花顺热榜 / 连板情绪</p>`);

  parts.push('<h3>一、情绪温度</h3>');
  parts.push(
    `<p>涨停 <b>${m.limitUp == null ? '—' : m.limitUp}</b> 只 · 跌停 ${m.limitDown == null ? '—' : m.limitDown} 只 · ` +
    `炸板 ${m.brokenCount == null ? '—' : m.brokenCount} 只（${m.brokenRate == null ? '—' : m.brokenRate}%） · ` +
    `最高 <b>${m.maxStreak == null ? '—' : m.maxStreak}</b> 板 · 晋级率 ${m.promotionRate == null ? '—' : m.promotionRate}% · ` +
    `昨涨停溢价 ${m.premium == null ? '—' : m.premium + '%'}</p>`
  );
  parts.push(
    `<p>情绪评分 <b>${m.score == null ? '—' : m.score}</b>（${escHtml(m.level || '—')} / ${escHtml(m.stage || '—')}）</p>`
  );

  const ladder = (m.ladder || []).filter((x) => x && x.stocks && x.stocks.length).slice(0, 7);
  parts.push('<h3>二、涨停梯队</h3>');
  if (ladder.length) {
    ladder.forEach((lv) => {
      const names = lv.stocks.slice(0, 8).map((s) => `${escHtml(s.name || s.code)}${s.statLabel ? `（${escHtml(s.statLabel)}）` : ''}`).join('、');
      parts.push(`<p><b>${lv.streak} 板</b>（${lv.count} 只）：${names}${lv.stocks.length > 8 ? ' 等' : ''}</p>`);
    });
  } else {
    parts.push('<p>暂无梯队数据。</p>');
  }

  const themes = (m.themes || []).slice(0, 8);
  if (themes.length) {
    parts.push('<h3>三、主线题材</h3>');
    parts.push(`<p>${themes.map((t) => `${escHtml(t.theme)} ${t.count} 只`).join(' · ')}</p>`);
  }

  parts.push('<h3>四、热榜 Top 10</h3>');
  if (rows.length) {
    parts.push(`<p>热榜快照时间：${escHtml(hotRec.capturedAt || hotRec.id || '—')}</p>`);
    rows.slice(0, 10).forEach((r, i) => {
      const reason = r.reason ? ` · ${escHtml(r.reason)}` : '';
      parts.push(
        `<p>${i + 1}. <b>${escHtml(r.name || r.ticker || '—')}</b>（${escHtml(r.ticker || '—')}）` +
        ` ${escHtml(fmtPct(r.changePct))} · 热度 ${r.heat == null ? '—' : r.heat}${reason}</p>`
      );
    });
  } else {
    parts.push('<p>今天还没有热榜记录。</p>');
  }

  parts.push('<h3>五、预案池</h3>');
  const stocks = plan && plan.stocks && typeof plan.stocks === 'object' ? Object.values(plan.stocks) : [];
  if (stocks.length) {
    stocks.forEach((s, i) => {
      const bits = [];
      if (s.strategy) bits.push(`策略：${escHtml(s.strategy)}`);
      if (s.theme) bits.push(`题材：${escHtml(s.theme)}`);
      if (s.trigger) bits.push(`触发：${escHtml(s.trigger)}`);
      if (s.position) bits.push(`仓位：${escHtml(s.position)}`);
      if (s.next) bits.push(`次日：${escHtml(s.next)}`);
      if (s.risk) bits.push(`风险：${escHtml(s.risk)}`);
      if (s.logic) bits.push(`逻辑：${escHtml(s.logic)}`);
      parts.push(`<p>${i + 1}. <b>${escHtml(s.name || s.code || '—')}</b>（${escHtml(s.code || '—')}）${bits.length ? '<br>' + bits.join(' · ') : ''}</p>`);
    });
  } else {
    parts.push('<p>电脑端还没有同步预案池。预案页保存后会自动同步，收盘复盘就能带上。</p>');
  }

  parts.push('<hr><p style="color:#888">本笔记由 8790 收盘自动复盘生成，仅作数据归档，不构成投资建议。</p>');
  return parts.join('\n');
}

function latestTradeDayRecord(day) {
  const ids = listRecordIds().filter((id) => id.slice(0, 10) === day);
  if (!ids.length) return null;
  // 优先取 15:00 收盘档；没有就取 15 点后的第一档，最后才退到当天最后一档
  const close1500 = ids.filter((id) => /_15-00$/.test(id));
  if (close1500.length) return readRecord(close1500[close1500.length - 1]);
  const afterClose = ids.filter((id) => {
    const m = String(id).match(/_(\d{2})-(\d{2})$/);
    return m && parseInt(m[1], 10) >= 15;
  });
  const pick = (afterClose.length ? afterClose[0] : ids[ids.length - 1]);
  return readRecord(pick);
}

function isAutoReviewWindow(d) {
  const mins = d.getHours() * 60 + d.getMinutes();
  return mins >= AUTO_REVIEW_HH * 60 + AUTO_REVIEW_MM && mins < AUTO_REVIEW_WINDOW_END;
}

async function maybeAutoReviewClose() {
  const now = new Date();
  const day = dateKey(now);
  if (!isAutoReviewWindow(now)) return;
  if (autoReviewDone(day)) return;
  if (autoReviewBusy) return;
  if (Date.now() - autoReviewLastTry < 5 * 60 * 1000) return;
  autoReviewLastTry = Date.now();

  // 交易日只认连板快照的 tradeDate；非交易日东财会回退到上一个交易日
  const snap = latestLimit;
  const tradeDate = String((snap && snap.tradeDate) || '').replace(/-/g, '');
  if (!snap || tradeDate !== day.replace(/-/g, '')) return;

  const hotRec = latestTradeDayRecord(day);
  if (!hotRec) return;

  autoReviewBusy = true;
  try {
    const plan = readPlanSnapshot(day);
    const title = `收盘复盘 ${day}`;
    // 标记文件丢了也不能重复写：先按标题查一次今天是否已经归档
    try {
      const folder = await findNotesFolder('复盘预案');
      if (folder) {
        const listed = await notesApi(`/notes?limit=100&page=1&folder=${encodeURIComponent(folder.id)}`);
        if ((listed.data || []).some((n) => n && n.title === title)) {
          markAutoReviewDone(day, { id: (listed.data || []).find((n) => n && n.title === title).id || '' });
          return;
        }
      }
    } catch (_) { /* 查询失败就继续创建，后面还有标记文件去重 */ }
    const html = buildAutoReviewHtml(day, snap, hotRec, plan);
    const note = await createNotesNote(title, html, '复盘预案');
    markAutoReviewDone(day, note);
    log(`📝 收盘自动复盘已存入原子笔记：${title} (${note.id || '?'})`);
  } catch (e) {
    log(`收盘自动复盘失败：${e.message || e}`);
  } finally {
    autoReviewBusy = false;
  }
}

/* ------------------------------------------------------------------ */
/* 记录存储                                                            */
/* ------------------------------------------------------------------ */

/** @type {Set<string>} 已有记录的 id（文件名） */
const recordIds = new Set();
/** @type {Set<string>} 已有记录的整点键 YYYY-MM-DD_HH */
const recordedHours = new Set();

function refreshRecordIndex() {
  recordIds.clear();
  recordedHours.clear();
  let files = [];
  try {
    files = fs.readdirSync(RECORDS_DIR).filter((f) => f.endsWith('.json') && !f.startsWith('.'));
  } catch (_) {}
  files.sort();
  for (const f of files) {
    const id = f.replace(/\.json$/, '');
    recordIds.add(id);
    const m = id.match(/^(\d{4}-\d{2}-\d{2})_(\d{2})-/);
    if (m) recordedHours.add(`${m[1]}_${m[2]}`);
  }
  // 删掉已经不存在的摘要，避免旧记录一直占内存
  for (const id of recordSummaryCache.keys()) {
    if (!recordIds.has(id)) recordSummaryCache.delete(id);
  }
  return files.length;
}

function recordFilePath(id) {
  if (!/^[\dA-Za-z_-]+$/.test(id)) return null;
  return path.join(RECORDS_DIR, `${id}.json`);
}

const recordReadCache = new Map(); // id -> { sig: mtime+size, rec }，记录文件变更时按签名自动失效
function readRecord(id) {
  const p = recordFilePath(id);
  if (!p) return null;
  let st;
  try { st = fs.statSync(p); } catch (_) { recordReadCache.delete(id); return null; }
  if (!st.isFile()) return null;
  const sig = st.mtimeMs + ':' + st.size;
  const hit = recordReadCache.get(id);
  if (hit && hit.sig === sig) return hit.rec;
  try {
    const rec = JSON.parse(fs.readFileSync(p, 'utf8'));
    recordReadCache.set(id, { sig, rec });
    if (recordReadCache.size > 700) recordReadCache.delete(recordReadCache.keys().next().value);
    return rec;
  } catch (e) {
    log(`读取记录失败 ${id}: ${e.message}`);
    return null;
  }
}

function listRecordIds() {
  try {
    return fs
      .readdirSync(RECORDS_DIR)
      .filter((f) => f.endsWith('.json') && !f.startsWith('.'))
      .map((f) => f.replace(/\.json$/, ''))
      .sort();
  } catch (_) {
    return [];
  }
}

/* 记录摘要缓存：首页左侧 900+ 条记录只需要摘要，不能每次请求都同步读 900 个文件 */
const recordSummaryCache = new Map();

function recordSummaryOf(id, rec) {
  if (!rec) return null;
  const rows = Array.isArray(rec.rows) ? rec.rows : [];
  return {
    id,
    sheetName: rec.sheetName || id,
    capturedAt: rec.capturedAt || '',
    count: rec.count == null ? rows.length : rec.count,
    reason: rec.reason || '',
    previewUrl: `/api/records/${encodeURIComponent(id)}`,
    xlsxUrl: `/api/export/${encodeURIComponent(id)}.xlsx`,
  };
}

function rememberRecordSummary(id, rec) {
  const item = recordSummaryOf(id, rec);
  if (item) recordSummaryCache.set(id, item);
}

async function ensureRecordSummaries(ids) {
  const missing = ids.filter((id) => !recordSummaryCache.has(id));
  if (!missing.length) return;
  // 分批异步读，避免一次开 900 个文件句柄；API 等待期间也不阻塞其它请求
  const BATCH = 48;
  for (let i = 0; i < missing.length; i += BATCH) {
    const part = missing.slice(i, i + BATCH);
    await Promise.all(part.map(async (id) => {
      const file = recordFilePath(id);
      if (!file) return;
      try {
        const raw = await fs.promises.readFile(file, 'utf8');
        const rec = JSON.parse(raw);
        rememberRecordSummary(id, rec);
      } catch (_) {}
    }));
  }
}

/* ------------------------------------------------------------------ */
/* 云端公开数据源：GitHub Pages / jsDelivr 双源互为备份                 */
/* 公开只读，Allow-Origin: *，手机在任何网络都能取，不依赖电脑开机      */
/* 云端格式 {fields:[...], rows:[[...]]}，需转换成本地对象数组格式      */
/* ------------------------------------------------------------------ */

const CLOUD_SOURCES = [
  // 顺序依据实测：fastly 的 @main 缓存最新；主域 jsDelivr 会落后约 1 天；
  // raw.githubusercontent 在本机浏览器里常被 ERR_ABORTED，只做最后兜底。
  'https://fastly.jsdelivr.net/gh/DZM520/ths-fupangongju-fuyao-24h@main/docs',
  'https://cdn.jsdelivr.net/gh/DZM520/ths-fupangongju-fuyao-24h@main/docs',
  'https://gcore.jsdelivr.net/gh/DZM520/ths-fupangongju-fuyao-24h@main/docs',
  'https://raw.githubusercontent.com/DZM520/ths-fupangongju-fuyao-24h/main/docs',
  'https://dzm520.github.io/ths-fupangongju-fuyao-24h',
];
const CLOUD_MAX_NEW = 120;
let cloudImportRunning = false;

async function cloudFetchJson(base, rel, ms = 9000) {
  const url = `${base}/${rel}${rel.includes('?') ? '&' : '?'}_t=${Date.now()}`;
  // 网络抖动/限流常有短暂性：单源内重试，避免一条记录因一次抖动就报“失败”
  let lastErr;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(ms),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) {
      lastErr = e;
      if (attempt < 2) await new Promise((done) => setTimeout(done, 300 * (attempt + 1)));
    }
  }
  throw lastErr;
}

/** "2026-11-09 12:00" 按北京时间转成 ISO 字符串 */
function cloudIso(s) {
  const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:00+08:00` : '';
}

/**
 * 时间 → 小时桶。云端/HF Actions 抓取会抖动，同一小时可能出 10:00 和 10:03 两条，
 * 同步时按「小时」去重，只保留离整点最近（minute 最小）的那条。
 */
function hourBucket(s) {
  const str = String(s || '').replace(/_/g, ' ');         /* id 形如 2026-12-05_10-00，也支持 "2026-12-05 10:00" */
  const m = str.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2})[:\-](\d{2})/);
  if (!m) return null;
  return { key: `${m[1]}-${m[2]}-${m[3]} ${m[4]}`, minute: Number(m[5]) };
}

/** 本地已有记录按小时归档：hourKey → 最接近整点的分钟数 */
function localHoursOf(ids) {
  const map = new Map();
  for (const id of ids) {
    const b = hourBucket(id);
    if (!b) continue;
    const cur = map.get(b.key);
    if (cur === undefined || b.minute < cur) map.set(b.key, b.minute);
  }
  return map;
}

/** 云端候选按小时去重：默认留 minute 最小的一条（离整点最近）；prefer='late' 时留最晚的一条 */
function dedupeByHour(items, prefer) {
  const seen = new Map();
  const kept = [];
  for (const it of items) {
    const b = hourBucket(it.time || it.id);
    if (!b) { kept.push(it); continue; }
    const cur = seen.get(b.key);
    if (!cur) { seen.set(b.key, it); continue; }
    const cm = hourBucket(cur.time || cur.id).minute;
    const better = prefer === 'late' ? b.minute > cm : b.minute < cm;
    if (better) seen.set(b.key, it);
  }
  for (const it of seen.values()) kept.push(it);
  return kept;
}

/** 云端一条记录 → 本地记录结构（renderTable 依赖这些字段名） */
function cloudToLocal(doc) {
  if (!doc || !Array.isArray(doc.rows)) return null;
  const id = String(doc.id || '');
  if (!/^[\dA-Za-z_-]+$/.test(id)) return null;
  const f = Array.isArray(doc.fields) ? doc.fields : ['rank', 'code', 'name', 'price', 'chg', 'heat', 'ex'];
  const at = (row, name, fallback) => {
    const i = f.indexOf(name);
    return i >= 0 && i < row.length ? row[i] : fallback;
  };
  const rows = doc.rows.map((row, i) => {
    if (!Array.isArray(row)) return null;
    const code = String(at(row, 'code', '') ?? '');
    const ex = String(at(row, 'ex', '') ?? '');
    const suffix = ex === '沪' ? '.SH' : (ex === '京' || ex === '北') ? '.BJ' : '.SZ';
    return {
      rank: at(row, 'rank', i + 1),
      ticker: code,
      thscode: code ? code + suffix : '',
      name: String(at(row, 'name', '') ?? ''),
      price: at(row, 'price', null),
      changePct: at(row, 'chg', null),
      heat: at(row, 'heat', null),
      exchange: ex,
      emRank: at(row, 'em', null),
    };
  }).filter(Boolean);
  if (!rows.length) return null;
  const time = String(doc.time || id.replace('_', ' ').replace(/-(\d{2})$/, ':$1'));
  return {
    id,
    sheetName: id,
    capturedAt: time,
    capturedAtIso: cloudIso(time),
    reason: 'cloud',
    count: rows.length,
    rows,
  };
}

/** 从云端补齐本机没有的记录；只新增，不覆盖已有数据 */
async function cloudImport() {
  const out = { ok: true, source: '', cloudTotal: 0, cloudDedup: 0, skippedByHour: 0, alreadyHave: 0, localTotal: 0, added: 0, skipped: 0, failed: 0, errors: [] };
  // 多源取并集：CDN 各节点缓存不同步（实测同一时刻 fastly 660 / 其它源 662），
  // 只取“第一个成功源”会因缓存滞后漏掉最新记录，误判“全部已有”。并发取所有源，选 times 最多的那份。
  const results = await Promise.all(CLOUD_SOURCES.map(async (base) => {
    try {
      const idx = await cloudFetchJson(base, 'times.json', 9000);
      if (idx && Array.isArray(idx.times)) return { base, times: idx.times };
    } catch (e) {
      out.errors.push(`${new URL(base).hostname}: ${e.message}`);
    }
    return null;
  }));
  const okResults = results.filter(Boolean).sort((a, b) => b.times.length - a.times.length);
  if (!okResults.length) {
    out.ok = false;
    out.error = '云端源都取不到：' + out.errors.join('；');
    return out;
  }
  const best = okResults[0];
  const times = best.times;
  out.source = best.base;
  out.cloudTotal = times.length;

  const localIds = new Set(listRecordIds());
  out.localTotal = localIds.size;
  /* 本机哪些小时已经有记录——这些小时不再从云端补，避免云端抖动（10:03 之类）跟本地整点记录并存 */
  const localHours = localHoursOf(localIds);
  const cloudItemsAll = times
    .map((t) => ({ id: t && t.id ? String(t.id) : '', time: (t && (t.time || t.id)) || '' }))
    .filter((o) => /^[\dA-Za-z_-]+$/.test(o.id));
  /* 同一小时云端可能有多条（整点前抖动 + 整点后补抓），只留离整点最近的那条 */
  const cloudItems = dedupeByHour(cloudItemsAll);
  out.cloudDedup = cloudItemsAll.length - cloudItems.length;
  const cloudIds = cloudItems.map((o) => o.id);
  // “已有”必须内容有效：文件存在但为空/损坏（旧 bug 或中断写入）应视为没有并重新下载，
  // 否则前端显示“全部已有”而本地数据其实为空。
  const localValid = new Set();
  for (const id of cloudIds) {
    if (!localIds.has(id)) continue;
    const p = recordFilePath(id);
    try {
      const d = JSON.parse(fs.readFileSync(p, 'utf8'));
      if (d && Array.isArray(d.rows) && d.rows.length > 0) localValid.add(id);
    } catch (_) {}
  }
  out.alreadyHave = localValid.size;

  let skippedHour = 0;
  const todo = [];
  for (const o of cloudItems) {
    if (localValid.has(o.id)) continue;
    const b = hourBucket(o.time || o.id);
    if (b && localHours.has(b.key)) { skippedHour++; continue; }   /* 本机已有这一小时 → 该段不同步 */
    todo.push(o.id);
  }
  out.skippedByHour = skippedHour;
  const limited = todo.slice(0, CLOUD_MAX_NEW);

  if (!limited.length) {
    if (out.source) log(`☁ 云端导入：云端 ${out.cloudTotal} 条（同小时去重 ${out.cloudDedup}），本地有效 ${out.alreadyHave} 条，本机已覆盖 ${skippedHour} 个小时，无需新增（源 ${out.source}）`);
    return out;
  }
  const todoIds = limited;

  for (const id of todoIds) {
    let doc = null;
    for (const base of CLOUD_SOURCES) {
      try {
        const d = await cloudFetchJson(base, `records/${encodeURIComponent(id)}.json`);
        if (d && Array.isArray(d.rows)) { doc = d; break; }
      } catch (_) {}
    }
    if (!doc) {
      out.failed++;
      if (out.errors.length < 5) out.errors.push(`${id}: 下载失败`);
      continue;
    }
    const rec = cloudToLocal(doc);
    if (!rec) { out.failed++; continue; }
    const file = recordFilePath(id);
    if (!file) { out.failed++; continue; }
    // 文件存在但内容有效 → 跳过；空/损坏 → 允许覆盖重写
    if (fs.existsSync(file)) {
      try {
        const old = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (old && Array.isArray(old.rows) && old.rows.length > 0) { out.skipped++; continue; }
      } catch (_) {}
    }
    try {
      const tmp = file + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(rec), 'utf8');
      fs.renameSync(tmp, file);
      out.added++;
    } catch (e) {
      out.failed++;
      if (out.errors.length < 5) out.errors.push(`${id}: ${e.message}`);
    }
  }
  if (out.added) refreshRecordIndex();
  log(`☁ 云端导入：云端 ${out.cloudTotal} 条（同小时去重 ${out.cloudDedup}），本地已有 ${out.alreadyHave} 条，本机小时覆盖跳过 ${out.skippedByHour}，新增 ${out.added}，跳过 ${out.skipped}，失败 ${out.failed}（源 ${out.source || '无'}）`);
  return out;
}

/* 连板情绪云端同步：GitHub Actions 每小时把快照存到仓库 data/limit/，
   本机通过 jsdelivr/GitHub Pages 读 limit-index.json 并补齐本地缺失快照。
   只新增、不覆盖本机已有数据（本机实时抓取优先）。 */
let limitCloudImportRunning = false;
// 连板快照由 Actions 写到仓库根 data/limit/，CDN base 必须指仓库根（不能带 /docs）。
const LIMIT_CLOUD_SOURCES = [
  // fastly 的 limit-index 是新鲜的（含当日 15:05 收盘快照），主域会落后
  'https://fastly.jsdelivr.net/gh/DZM520/ths-fupangongju-fuyao-24h@main',
  'https://cdn.jsdelivr.net/gh/DZM520/ths-fupangongju-fuyao-24h@main',
  'https://gcore.jsdelivr.net/gh/DZM520/ths-fupangongju-fuyao-24h@main',
  'https://raw.githubusercontent.com/DZM520/ths-fupangongju-fuyao-24h/main',
];
async function cloudFetchBuffer(base, rel, ms = 9000) {
  const url = `${base}/${rel}${rel.includes('?') ? '&' : '?'}_t=${Date.now()}`;
  let lastErr;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(url, { headers: { Accept: '*/*' }, signal: AbortSignal.timeout(ms) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return Buffer.from(await r.arrayBuffer());
    } catch (e) {
      lastErr = e;
      if (attempt < 2) await new Promise((done) => setTimeout(done, 300 * (attempt + 1)));
    }
  }
  throw lastErr;
}

/* 收盘快照云端补齐（data/limit 只放交易日 15:05 收盘，情绪页历史曲线用） */
async function importCloudLimitClose(out) {
  let idx = null;
  for (const base of LIMIT_CLOUD_SOURCES) {
    try {
      const d = await cloudFetchJson(base, 'data/limit-index.json', 8000);
      if (d && Array.isArray(d.items)) { idx = d; out.source = base; break; }
    } catch (_) {}
  }
  if (!idx) {
    out.closeError = '取不到云端 limit-index.json（可能 workflow 尚未运行）';
    return;
  }
  out.cloudTotal = idx.items.length;
  const localIds2 = listLimitIds();
  const local = new Set(localIds2);
  const localHours2 = localHoursOf(localIds2);
  const items = idx.items
    .filter((it) => it && /^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}$/.test(it.id))
    .map((it) => ({ id: it.id, time: it.capturedAt || it.time || it.id }));
  /* 同一小时云端可能抓了多次：留最晚那条（收盘 15:05 这类更接近真实收盘） */
  const dedupItems = dedupeByHour(items, 'late');
  out.cloudDedup = items.length - dedupItems.length;
  let skippedHour = 0;
  const todo = [];
  for (const it of dedupItems) {
    if (local.has(it.id)) continue;
    const b = hourBucket(it.time || it.id);
    if (b && localHours2.has(b.key)) { skippedHour++; continue; }   /* 本机这一小时已有快照 → 不同步 */
    todo.push(it.id);
  }
  out.skippedByHour = skippedHour;
  out.alreadyHave = idx.items.filter((it) => it && local.has(it.id)).length;
  if (!todo.length) {
    log(`☁ 连板云端同步：云端 ${out.cloudTotal} 条（同小时去重 ${out.cloudDedup}），本地已有 ${out.alreadyHave} 条，本机小时覆盖跳过 ${skippedHour} 个小时，无需新增`);
    return;
  }
  for (const id of todo) {
    let snap = null;
    for (const base of LIMIT_CLOUD_SOURCES) {
      try {
        const d = await cloudFetchJson(base, `data/limit/${encodeURIComponent(id)}.json`, 8000);
        if (d && d.sentiment) { snap = d; break; }
      } catch (_) {}
    }
    if (!snap) { out.failed++; if (out.errors.length < 5) out.errors.push(`${id}: 下载失败`); continue; }
    try {
      saveLimitSnapshot(snap, id);
      out.added++;
    } catch (e) { out.failed++; if (out.errors.length < 8) out.errors.push(`${id}: ${e.message}`); }
  }
  log(`☁ 连板云端同步：云端 ${out.cloudTotal} 条（同小时去重 ${out.cloudDedup}），已有 ${out.alreadyHave}，本机小时覆盖跳过 ${out.skippedByHour}，新增 ${out.added}，失败 ${out.failed}（源 ${out.source || '无'}）`);
}

/* 时点连板云端补齐（data/limit-hourly/<记录id>.json.gz）：云端给每条热榜记录同 id 落一份完整
   连板快照，本机离线错过的小时可按索引逐个拉回；本机该小时已有自己的快照就跳过，避免重复/覆盖。 */
const HOURLY_CLOUD_MAX_NEW = 600;
async function importCloudLimitHourly(out) {
  let idx = null;
  for (const base of LIMIT_CLOUD_SOURCES) {
    try {
      const d = await cloudFetchJson(base, 'data/limit-hourly-index.json', 8000);
      if (d && Array.isArray(d.items)) { idx = d; out.hourlySource = base; break; }
    } catch (_) {}
  }
  if (!idx) {
    out.hourlyError = '取不到云端 limit-hourly-index.json（云端可能尚未产出时点快照）';
    return;
  }
  const items = idx.items
    .filter((it) => it && /^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}$/.test(it.id))
    .map((it) => ({ id: it.id }))
    .sort((a, b) => b.id.localeCompare(a.id)); // 最新在前：一次同步优先补齐最近的档
  out.hourlyCloudTotal = items.length;
  const localIds = listHourlyLimitIds();
  const localSet = new Set(localIds);
  const localHourKeys = new Set(localIds.map((id) => String(id).slice(0, 13)));
  const todo = [];
  for (const it of items) {
    if (localSet.has(it.id)) { out.hourlyAlreadyHave++; continue; }
    if (localHourKeys.has(it.id.slice(0, 13))) { out.hourlySkippedByHour++; continue; }
    todo.push(it.id);
  }
  if (!todo.length) {
    log(`☁ 时点连板云端同步：云端 ${out.hourlyCloudTotal} 条，本地已有 ${out.hourlyAlreadyHave}，本机小时覆盖跳过 ${out.hourlySkippedByHour}，无需新增`);
    return;
  }
  const batch = todo.slice(0, HOURLY_CLOUD_MAX_NEW);
  out.hourlyRemaining = Math.max(0, todo.length - batch.length);
  const sources = out.hourlySource
    ? [out.hourlySource, ...LIMIT_CLOUD_SOURCES.filter((s) => s !== out.hourlySource)]
    : LIMIT_CLOUD_SOURCES;
  for (const id of batch) {
    let snap = null;
    for (const base of sources) {
      try {
        const buf = await cloudFetchBuffer(base, `data/limit-hourly/${encodeURIComponent(id)}.json.gz`, 8000);
        const d = JSON.parse(zlib.gunzipSync(buf).toString('utf8'));
        if (d && d.sentiment && Array.isArray(d.limitUp)) { snap = d; break; }
      } catch (_) {}
    }
    if (!snap) {
      out.hourlyFailed++;
      if (out.errors.length < 8) out.errors.push(`hourly ${id}: 下载/解压失败`);
      continue;
    }
    try {
      saveHourlyLimitSnapshot(snap, id);
      out.hourlyAdded++;
      localSet.add(id);
      localHourKeys.add(id.slice(0, 13));
    } catch (e) {
      out.hourlyFailed++;
      if (out.errors.length < 8) out.errors.push(`hourly ${id}: ${e.message}`);
    }
  }
  log(`☁ 时点连板云端同步：云端 ${out.hourlyCloudTotal} 条，已有 ${out.hourlyAlreadyHave}，本机小时覆盖跳过 ${out.hourlySkippedByHour}，新增 ${out.hourlyAdded}，失败 ${out.hourlyFailed}${out.hourlyRemaining ? `，余 ${out.hourlyRemaining} 条下次继续` : ''}（源 ${out.hourlySource || '无'}）`);
}

async function limitCloudImport() {
  const out = {
    ok: true, cloudTotal: 0, cloudDedup: 0, skippedByHour: 0, alreadyHave: 0, added: 0, failed: 0, errors: [], source: '',
    hourlyCloudTotal: 0, hourlyAlreadyHave: 0, hourlySkippedByHour: 0, hourlyAdded: 0, hourlyFailed: 0, hourlyRemaining: 0, hourlySource: '',
  };
  if (limitCloudImportRunning) return { ok: true, busy: true };
  limitCloudImportRunning = true;
  try {
    await importCloudLimitClose(out);
    await importCloudLimitHourly(out);
    if (out.closeError) { out.ok = false; out.error = out.closeError; }
    return out;
  } finally {
    limitCloudImportRunning = false;
  }
}

/* ------------------------------------------------------------------ */
/* 运行状况：自启方式探测 + 整点覆盖率                                  */
/* ------------------------------------------------------------------ */

// 计划任务是否真实存在：文件 + 注册表 + schtasks 兜底探测，任一命中即认为存在。
// 只看 autostart.json 的标记会出现「标记写着开机级、系统里其实没任务」的假阳性。
const taskExistsCache = new Map();
function taskExists(name) {
  if (!name || !/^[\w.-]+$/.test(name)) return false;
  const hit = taskExistsCache.get(name);
  if (hit && Date.now() - hit.at < 60 * 1000) return hit.val;
  let exists = false;
  try {
    const f = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'Tasks', name);
    if (fs.existsSync(f)) exists = true;
  } catch (_) {}
  if (!exists) {
    try {
      const out = execFileSync('reg', [
        'query',
        `HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Schedule\\TaskCache\\Tree\\${name}`,
      ], { timeout: 4000, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }).toString();
      if (out && out.trim()) exists = true;
    } catch (_) {}
  }
  if (!exists) {
    try {
      execFileSync('schtasks.exe', ['/Query', '/TN', name], {
        timeout: 5000, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
      });
      exists = true;
    } catch (e) {
      /* 「拒绝访问」不等于存在：13.7.26 曾据此把已删除的任务报成仍在（误报 bootLevel）。
         真存在时上面的 Tasks\<name> 文件检查或 reg query 已经命中，这里一律按不存在处理。 */
    }
  }
  taskExistsCache.set(name, { at: Date.now(), val: exists });
  return exists;
}

/* ---------------- 应用内自启控制 ----------------
 * 开启：给当前登录用户写 HKCU\...\Run\FuyaoHot = "<安装目录>\FuyaoHot.exe" --min
 * 关闭：删该 Run 值，并清掉旧版本遗留的登录/开机计划任务
 * 服务以 SYSTEM 身份运行时，写入「当前交互用户」的 HKU\<SID> 而不是 SYSTEM 自己的 HKCU。
 */
const AUTOSTART_RUN_NAME = 'FuyaoHot';
const AUTOSTART_LEGACY_TASKS = ['FuyaoHotDesktop', 'Fuyao247Guard', 'Fuyao247Server'];
let _autostartCtx = { at: 0, hive: '', runPath: '' };

function isSystemProfile() {
  const up = String(process.env.USERPROFILE || '').replace(/\//g, '\\').toLowerCase();
  if (/\\systemprofile(\\|$)/.test(up)) return true;
  return !process.env.USERPROFILE && !process.env.APPDATA;
}

function decodeOem(buf) {
  if (!buf || !buf.length) return '';
  if (typeof buf === 'string') return buf;
  try { return new TextDecoder('gbk').decode(buf); } catch (_) { return Buffer.from(buf).toString('utf8'); }
}

function regCmd(args) {
  try {
    const buf = execFileSync('reg.exe', args, {
      timeout: 5000, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { ok: true, out: decodeOem(buf) };
  } catch (e) {
    return { ok: false, out: decodeOem(e && e.stdout), err: decodeOem(e && e.stderr) || String((e && e.message) || '') };
  }
}

function interactiveUserSid() {
  // 直接枚举 HKU 里已加载的用户配置：服务以 SYSTEM 运行时也能找到当前登录用户，
  // 不依赖 PowerShell/WMI（在计划任务会话下可能超时或失败）。
  const r = regCmd(['query', 'HKU']);
  if (!r.ok) return '';
  for (const line of r.out.split(/\r?\n/)) {
    const m = line.trim().match(/^HKEY_USERS\\(S-1-5-21-\d+-\d+-\d+-\d+)$/i);
    if (!m) continue;
    const v = regCmd(['query', `HKU\\${m[1]}\\Volatile Environment`]);
    if (!v.ok) continue;
    const um = v.out.match(/^\s*USERNAME\s+REG_\w+\s+(.+?)\s*$/im);
    if (!um) continue;
    const user = um[1].trim();
    if (/^system$/i.test(user) || /\$$/.test(user)) continue;
    return m[1];
  }
  return '';
}

function autostartRegCtx() {
  const now = Date.now();
  if (_autostartCtx.at && now - _autostartCtx.at < 5 * 60 * 1000) return _autostartCtx;
  let hive = 'HKCU';
  if (isSystemProfile()) {
    const sid = interactiveUserSid();
    hive = sid ? `HKU\\${sid}` : '';
  }
  const ctx = {
    at: hive ? now : now - 4.7 * 60 * 1000,
    hive,
    runPath: hive ? `${hive}\\Software\\Microsoft\\Windows\\CurrentVersion\\Run` : '',
  };
  _autostartCtx = ctx;
  return ctx;
}

function readAutostartRun() {
  const ctx = autostartRegCtx();
  if (!ctx.runPath) return { exists: false, value: '', hive: '' };
  const r = regCmd(['query', ctx.runPath, '/v', AUTOSTART_RUN_NAME]);
  if (!r.ok) return { exists: false, value: '', hive: ctx.hive };
  const m = r.out.match(new RegExp(`^\\s*${AUTOSTART_RUN_NAME}\\s+REG_\\w+\\s+(.+?)\\s*$`, 'im'));
  return { exists: !!m, value: m ? m[1] : '', hive: ctx.hive };
}

function resolveDesktopExe() {
  const cands = [path.join(ROOT, 'FuyaoHot.exe')];
  const ctx = autostartRegCtx();
  if (ctx.hive) {
    const r = regCmd(['query', `${ctx.hive}\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\FuyaoHot`, '/v', 'InstallLocation']);
    if (r.ok) {
      const m = r.out.match(/^\s*InstallLocation\s+REG_\w+\s+(.+?)\s*$/im);
      if (m) cands.push(path.join(m[1].trim(), 'FuyaoHot.exe'));
    }
  }
  for (const c of cands) {
    try { if (c && fs.existsSync(c)) return c; } catch (_) {}
  }
  return '';
}

const AUTOSTART_OFF_FLAG = path.join(DATA_DIR, 'autostart.off.flag');
function autostartSuppressed() {
  try { return fs.existsSync(AUTOSTART_OFF_FLAG); } catch (_) { return false; }
}
function setAutostartSuppressed(on) {
  try {
    if (on) fs.writeFileSync(AUTOSTART_OFF_FLAG, new Date().toISOString(), 'utf8');
    else if (fs.existsSync(AUTOSTART_OFF_FLAG)) fs.unlinkSync(AUTOSTART_OFF_FLAG);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message || String(e) };
  }
}

function getAutostartState() {
  if (process.platform !== 'win32') {
    return { supported: false, enabled: false, mode: null, bootLevel: false, runValue: null, tasks: [], detail: [] };
  }
  const run = readAutostartRun();
  const tasks = AUTOSTART_LEGACY_TASKS.filter((n) => taskExists(n));
  const suppressed = autostartSuppressed();
  const enabled = !suppressed && (run.exists || tasks.length > 0);
  const mode = enabled ? (run.exists ? 'run' : 'task') : null;
  const detail = [];
  if (enabled) {
    if (run.exists) detail.push('登录 Windows 后自动启动');
    if (tasks.length) detail.push(`计划任务：${tasks.join('、')}`);
  } else {
    detail.push('未开启');
  }
  return {
    supported: true,
    enabled,
    mode,
    bootLevel: enabled && tasks.includes('Fuyao247Server'),
    runValue: run.exists ? run.value : null,
    tasks,
    suppressed,
    detail,
    exePath: resolveDesktopExe(),
  };
}

/* /api/status 被前端高频轮询，而自启状态每次都要起 schtasks / reg 进程（实测 90ms+）。
   这里做 15 秒记忆；开关一变就立刻失效，保证按钮状态实时。 */
let autoStateCache = { at: 0, val: null };

function getAutostartStateCached() {
  const now = Date.now();
  if (autoStateCache.val && now - autoStateCache.at < 15 * 1000) return autoStateCache.val;
  const val = getAutostartState();
  autoStateCache = { at: now, val };
  return val;
}

function invalidateAutostartCache() {
  autoStateCache = { at: 0, val: null };
}

function deleteLegacyTask(name) {
  if (!taskExists(name)) return { ok: true };
  try {
    execFileSync('schtasks.exe', ['/Delete', '/TN', name, '/F'], {
      timeout: 10000, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    });
    taskExistsCache.delete(name);
    return { ok: true };
  } catch (e) {
    const msg = decodeOem(e && e.stderr) || decodeOem(e && e.stdout) || String((e && e.message) || '');
    return { ok: false, error: `删除计划任务 ${name} 失败：${msg.trim()}` };
  }
}

function setAutostart(enabled) {
  if (process.platform !== 'win32') return { ok: false, error: '当前系统不支持此开关' };
  const cur = getAutostartState();
  if (enabled && cur.enabled) return Object.assign({ ok: true }, cur);
  if (enabled) {
    const exe = resolveDesktopExe();
    if (!exe) return { ok: false, error: '找不到 FuyaoHot.exe，请重新安装桌面版' };
    const ctx = autostartRegCtx();
    if (!ctx.runPath) return { ok: false, error: '无法定位当前用户的启动项' };
    const r = regCmd(['add', ctx.runPath, '/v', AUTOSTART_RUN_NAME, '/t', 'REG_SZ', '/d', `"${exe}" --min`, '/f']);
    if (!r.ok) return { ok: false, error: '写入开机启动项失败：' + (r.err || '').trim() };
    const sf = setAutostartSuppressed(false);
    if (!sf.ok) return { ok: false, error: '清除停用标记失败：' + sf.error };
    // 旧版本遗留的计划任务尽力清掉；无权限时由单实例锁兜底，不阻塞开关。
    for (const name of AUTOSTART_LEGACY_TASKS) deleteLegacyTask(name);
  } else {
    // 停用标记由桌面壳在 --min 启动时读取；即使旧计划任务无权限删除，也不会再拉起。
    const sf = setAutostartSuppressed(true);
    if (!sf.ok) return { ok: false, error: '写入停用标记失败：' + sf.error };
    const ctx = autostartRegCtx();
    const run = readAutostartRun();
    if (run.exists && ctx.runPath) regCmd(['delete', ctx.runPath, '/v', AUTOSTART_RUN_NAME, '/f']);
    for (const name of AUTOSTART_LEGACY_TASKS) deleteLegacyTask(name);
  }
  taskExistsCache.clear();
  invalidateAutostartCache();
  const st = getAutostartState();
  if (enabled && !st.enabled) return Object.assign({ ok: false, error: '开启后未检测到启动项，请检查系统权限' }, st);
  if (!enabled && st.enabled) return Object.assign({ ok: false, error: '关闭后仍检测到自启项，请检查系统权限' }, st);
  return Object.assign({ ok: true }, st);
}

function keyToDate(hk) {
  const [d, h] = String(hk).split('_');
  const [y, m, dd] = d.split('-').map(Number);
  return new Date(y, m - 1, dd, Number(h) || 0, 0, 0, 0);
}

// 整点覆盖率：total 为理论上应有的整点数，missing 为缺的整点（最近 60 个）
function computeCoverage(days) {
  const have = new Set(listRecordIds().map((id) => id.slice(0, 13)));
  const now = new Date();
  now.setMinutes(0, 0, 0);

  let start;
  if (days && days > 0) {
    start = new Date(now);
    start.setDate(start.getDate() - (days - 1));
    start.setHours(0, 0, 0, 0);
  } else {
    const first = [...have].sort()[0];
    if (!first) return { from: null, to: hourKey(now), total: 0, covered: 0, missingCount: 0, coverage: 100, missing: [] };
    start = keyToDate(first);
  }

  const missing = [];
  let total = 0;
  let covered = 0;
  const cursor = new Date(start);
  while (cursor <= now) {
    const k = hourKey(cursor);
    total++;
    if (have.has(k)) covered++;
    else missing.push(k);
    cursor.setHours(cursor.getHours() + 1);
  }

  return {
    days: days || 0,
    from: hourKey(start),
    to: hourKey(now),
    total,
    covered,
    missingCount: total - covered,
    coverage: total ? Number(((covered / total) * 100).toFixed(1)) : 100,
    missing: missing.slice(-60),
  };
}

/* ------------------------------------------------------------------ */
/* 手机访问：局域网地址 + 二维码                                        */
/* ------------------------------------------------------------------ */

/* 网卡优先级：真实 Wi-Fi / 以太网 > 其它，Windows 移动热点(192.168.137.x)垫底。
   之前直接取第一个非虚拟网卡，本机热点网卡常排在前面，会把
   http://192.168.137.1:8790 当首选地址发给手机，手机连上去必然失败。 */
function lanIpRank(name, ip) {
  if (/^(tun|tap|docker|vEthernet|VMware|VirtualBox|Loopback)/i.test(name)) return 30;
  if (/^192\.168\.137\./.test(ip)) return 20;   // Windows 移动热点固定网段
  if (/^(WLAN|Wi-Fi|WiFi|以太网|Ethernet|en|wlan)/i.test(name)) return 0;
  return 10;
}

/* os.networkInterfaces() 在 Windows 上偶尔要 100~250ms，状态轮询/发现广播不能每次都现查 */
let nicCache = { at: 0, list: null };
function networkInterfacesCached() {
  if (nicCache.list && Date.now() - nicCache.at < 30000) return nicCache.list;
  let list = {};
  try { list = os.networkInterfaces() || {}; } catch (_) { list = nicCache.list || {}; }
  nicCache = { at: Date.now(), list };
  return list;
}

function lanIpList() {
  const ifaces = networkInterfacesCached();
  const rows = [];
  for (const name of Object.keys(ifaces)) {
    for (const it of ifaces[name] || []) {
      if (it.family !== 'IPv4' || it.internal) continue;
      if (it.address.startsWith('169.254.')) continue;
      rows.push({ ip: it.address, rank: lanIpRank(name, it.address) });
    }
  }
  rows.sort((a, b) => a.rank - b.rank);
  const out = [];
  for (const r of rows) if (out.indexOf(r.ip) < 0) out.push(r.ip);
  return out;
}

function firstLanIp() {
  return lanIpList()[0] || '';
}

function lanUrl() {
  if (cfg.host && cfg.host !== '0.0.0.0') return '';
  const ip = firstLanIp();
  return ip ? `http://${ip}:${actualPort}/` : '';
}

/** 所有候选内网 IP（多网卡 / 虚拟网卡时都给出来，方便手机上换一个试） */
function allLanIps() {
  return lanIpList();
}

/* ------------------------------------------------------------------ */
/* 局域网发现：UDP 8791 应答 + 定时广播                                   */
/* 手机连不上多半是「电脑 IP 变了、扫码/手填的还是旧 IP」。UDP 发现让手机   */
/* 不用扫 254 个地址也能拿到当前 IP，扫不到时再回退逐台探测。                */
/* ------------------------------------------------------------------ */
const DISCOVERY_PORT = 8791;
let discoverySock = null;
let discoveryTimer = null;

function discoveryPayload() {
  return JSON.stringify({
    app: 'fuyao247',
    name: os.hostname(),
    port: actualPort,
    ips: allLanIps(),
    version: VERSION,
    pid: process.pid,
    ts: Date.now(),
  });
}

/** 各网卡的广播地址（255.255.255.255 有些路由器不放行，逐网段再发一份） */
let broadcastCache = { at: 0, list: ['255.255.255.255'] };
function broadcastAddresses() {
  if (Date.now() - broadcastCache.at < 60000) return broadcastCache.list;
  const out = ['255.255.255.255'];
  try {
    const ifaces = networkInterfacesCached();
    for (const name of Object.keys(ifaces)) {
      for (const it of ifaces[name] || []) {
        if (it.family !== 'IPv4' || it.internal || !it.netmask) continue;
        const ip = it.address.split('.').map(Number);
        const mask = it.netmask.split('.').map(Number);
        if (ip.length !== 4 || mask.length !== 4) continue;
        const bc = ip.map((n, i) => (n & mask[i]) | (~mask[i] & 255)).join('.');
        if (out.indexOf(bc) < 0) out.push(bc);
      }
    }
  } catch (_) {}
  broadcastCache = { at: Date.now(), list: out };
  return out;
}

function startDiscovery() {
  if (process.env.FUYAO_NO_DISCOVERY) return;
  if (discoverySock) return;  const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  discoverySock = sock;
  sock.on('error', () => {
    try { sock.close(); } catch (_) {}
    if (discoverySock === sock) discoverySock = null;
  });
  sock.on('message', (msg, rinfo) => {
    const s = msg.toString('utf8', 0, Math.min(msg.length, 64));
    if (!/fuyao/i.test(s)) return;                    /* 只应答自家协议，别乱回广播 */
    /* 关键：Windows 会把本机广播回送给监听 socket；不跳过自己的包，
       应答又会触发下一次应答，形成 UDP 风暴，CPU 直接打满。 */
    try {
      const own = JSON.parse(msg.toString('utf8'));
      if (own && own.pid === process.pid) return;
    } catch (_) {}
    const buf = Buffer.from(discoveryPayload());
    try {
      sock.send(buf, 0, buf.length, rinfo.port, rinfo.address, () => {});
    } catch (_) {}
  });
  sock.bind(DISCOVERY_PORT, '0.0.0.0', () => {
    try { sock.setBroadcast(true); } catch (_) {}
    const beacon = () => {
      const buf = Buffer.from(discoveryPayload());
      for (const addr of broadcastAddresses()) {
        try { sock.send(buf, 0, buf.length, DISCOVERY_PORT, addr, () => {}); } catch (_) {}
      }
    };
    beacon();
    discoveryTimer = setInterval(beacon, 10000);
    if (discoveryTimer.unref) discoveryTimer.unref();
    log(`📡 局域网发现已开启：UDP ${DISCOVERY_PORT}（手机点「与电脑同步」可自动找到本机）`);
  });
}

/* ------------------------------------------------------------------ */
/* USB：adb reverse（数据线直连，手机访问 127.0.0.1:8790 = 电脑的 8790）    */
/* 没装 adb 也能用「USB 网络共享」，这条只是给装了平台工具的人更省事。        */
/* ------------------------------------------------------------------ */
let adbPathCache = null;
function adbPath() {
  if (adbPathCache) return adbPathCache;
  const cands = [
    'adb',
    'C:\\platform-tools\\adb.exe',
    'C:\\adb\\adb.exe',
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk', 'platform-tools', 'adb.exe') : '',
    'E:\\AI\\FuyaoHot\\fuyao-build\\sdk\\platform-tools\\adb.exe',
    path.join(ROOT, 'tools', 'platform-tools', 'adb.exe'),
  ].filter(Boolean);
  for (const c of cands) {
    try {
      execFileSync(c, ['version'], { stdio: 'ignore', timeout: 4000, windowsHide: true });
      adbPathCache = c;
      return c;
    } catch (_) {}
  }
  return '';
}

function runAdb(adb, args) {
  try {
    const out = execFileSync(adb, args, { encoding: 'utf8', timeout: 10000, windowsHide: true });
    return { ok: true, out: out || '' };
  } catch (e) {
    return { ok: false, out: `${(e.stdout || '')}${(e.stderr || '')}${e.message || ''}` };
  }
}

/** 异步版 adb：自动 USB 转发每 30 秒跑一次，绝不能阻塞 Node 主线程 */
function runAdbAsync(adb, args) {
  return new Promise((resolve) => {
    execFile(adb, args, { encoding: 'utf8', timeout: 8000, windowsHide: true }, (err, stdout, stderr) => {
      resolve({ ok: !err, out: `${stdout || ''}${stderr || ''}${err ? (err.message || '') : ''}` });
    });
  });
}

function parseAdbDevices(text) {
  return String(text || '')
    .split(/\r?\n/)
    .slice(1)
    .map((s) => s.trim())
    .filter((s) => /\tdevice$/.test(s))
    .map((s) => s.split('\t')[0]);
}

/* 插线即同步：手机开过一次 USB 调试后，电脑这边每 30 秒检查一次，
   有设备就把 tcp:8790 反向映射建好（拔插后会自动补），手机 App 的「USB 同步」直接走 127.0.0.1 */
let autoReverseTimer = null;
let autoReverseSeen = '';
let autoReverseBusy = false;
function startUsbAutoReverse() {
  if (autoReverseTimer) return;
  const tick = async () => {
    if (autoReverseBusy) return;
    const adb = adbPath();
    if (!adb) return;
    autoReverseBusy = true;
    try {
      const d = await runAdbAsync(adb, ['devices']);
      if (!d.ok) return;
      const devices = parseAdbDevices(d.out);
      if (!devices.length) { autoReverseSeen = ''; return; }
      const key = devices.join(',');
      // 设备列表没变就不重复跑 reverse，避免每 30 秒白占 CPU
      if (key === autoReverseSeen) return;
      for (const serial of devices) {
        await runAdbAsync(adb, ['-s', serial, 'reverse', `tcp:${actualPort}`, `tcp:${actualPort}`]);
      }
      autoReverseSeen = key;
      log(`🔌 USB 自动转发已建立：${devices.length} 台设备 → 手机访问 127.0.0.1:${actualPort}`);
    } finally {
      autoReverseBusy = false;
    }
  };
  setTimeout(tick, 2000);
  autoReverseTimer = setInterval(tick, 30000);
  if (autoReverseTimer.unref) autoReverseTimer.unref();
}

/* 手机插着线但没开 USB 网络共享时，Windows 只会出现一个 WPD/MTP 设备。
   拿来提示「线已插上、共享没开」，比干巴巴一句「未连接」好排查。 */
let usbPhoneCache = { at: 0, val: { connected: false, model: '' } };
let usbPhoneBusy = false;
function detectUsbPhone() {
  // 同步只返回缓存；真正探测走 detectUsbPhoneAsync，避免 /api/usb 阻塞事件循环
  return usbPhoneCache.val;
}
function detectUsbPhoneAsync() {
  if (Date.now() - usbPhoneCache.at < 15000) return Promise.resolve(usbPhoneCache.val);
  if (usbPhoneBusy) return Promise.resolve(usbPhoneCache.val);
  usbPhoneBusy = true;
  return new Promise((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-Command',
      'Get-PnpDevice -Class WPD -PresentOnly -ErrorAction SilentlyContinue | Select-Object -ExpandProperty FriendlyName',
    ], { encoding: 'utf8', timeout: 3000, windowsHide: true }, (err, stdout) => {
      let val = { connected: false, model: '' };
      try {
        const names = String(stdout || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
        const hit = names.find((n) => /vivo|xiaomi|redmi|huawei|honor|oppo|oneplus|samsung|meizu|realme|android|pixel|phone|手机/i.test(n)) || names[0];
        if (hit) val = { connected: true, model: hit };
      } catch (_) {}
      usbPhoneCache = { at: Date.now(), val };
      usbPhoneBusy = false;
      resolve(val);
    });
  });
}

/** 公网下载页：写在 data/config.json 的 shareUrl，任何网络都能打开 */
function shareUrl() {
  return String(cfg.shareUrl || '').trim();
}

/** 安卓安装包公网直链：写在 data/config.json 的 shareApk；没配就从下载页推 */
function shareApk() {
  const v = String(cfg.shareApk || '').trim();
  if (v) return v;
  const page = shareUrl();
  if (!page) return '';
  try {
    const u = new URL(page);
    u.pathname = u.pathname.replace(/[^/]*$/, 'FuyaoHotLocal.apk');
    return u.toString();
  } catch (e) { return ''; }
}

// 二维码：只在局域网地址变化时重新生成，结果缓存在 public/ 下
async function fetchQr(url, fileName, urlFile) {
  const file = path.join(PUBLIC_DIR, fileName);
  const mark = path.join(DATA_DIR, urlFile);
  try {
    if (fs.existsSync(file) && fs.existsSync(mark) && fs.readFileSync(mark, 'utf8').trim() === url) return true;
    const api = 'https://api.qrserver.com/v1/create-qr-code/?size=320x320&margin=10&data=' + encodeURIComponent(url);
    const r = await fetch(api, { signal: AbortSignal.timeout(10000) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length < 200) throw new Error('二维码数据异常');
    fs.writeFileSync(file, buf);
    fs.writeFileSync(mark, url, 'utf8');
    return true;
  } catch (e) {
    log(`二维码生成失败（${fileName}）：${e.message}`);
    return false;
  }
}

async function refreshQr() {
  const url = lanUrl();
  if (!url) return;
  const okSite = await fetchQr(url, 'qr.png', 'qr-url.txt');
  // 第二个码直接指向公网 APK 直链：任何网络扫码都能下到最新版
  const apkTarget = shareApk() || shareUrl() || (url + 'FuyaoHotLocal.apk');
  const okApk = await fetchQr(apkTarget, 'qr-apk.png', 'qr-apk-url.txt');
  if (okSite) log(`📱 手机访问：${url}${okApk ? '（网页码 + 安装包码均已生成）' : ''}`);
}

/* ------------------------------------------------------------------ */
/* 扶摇 API                                                           */
/* ------------------------------------------------------------------ */

async function apiGet(pathname, params, key, timeoutMs = 25000) {
  const url = new URL(pathname, FUYAO_BASE);
  Object.entries(params || {}).forEach(([k, v]) => url.searchParams.set(k, v));

  const resp = await fetch(url, {
    method: 'GET',
    headers: { 'X-api-key': key, Accept: 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
  });

  const text = await resp.text();
  if (resp.status === 401 || resp.status === 403) throw new Error(`HTTP ${resp.status} · Key 无效或无权限：${text.slice(0, 120)}`);
  if (resp.status === 429) throw new Error(`HTTP 429 · 调用频率超限，请稍后再试`);
  if (!resp.ok) throw new Error(`HTTP ${resp.status} · ${text.slice(0, 160)}`);

  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error('返回不是合法 JSON：' + text.slice(0, 120));
  }
  if (json.code !== 0) throw new Error(`API code=${json.code}：${json.message || json.msg || '未知错误'}`);
  return json.data;
}

function hotHistoryToday() {
  const d = new Date();
  const p = n => (n < 10 ? '0' + n : '' + n);
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

/* ---------- 历史热榜「当时信息」补充 ----------
   1) 优先读本机该日 15:00 热榜记录（现价 / 涨跌幅 / 热度，最准）；
   2) 再叠加同时点涨停快照（涨停 / N连板 / 炸板 / 原因）；
   3) 本机没有记录的老日期，用扶摇历史日K截取当天收盘价，按前收算涨跌幅兜底。 */
const histDayQuoteCache = new Map();

function ymdFromMsCst(ms) {
  const d = new Date(Number(ms) + 8 * 3600000);
  if (!Number.isFinite(d.getTime())) return '';
  const p = (n) => (n < 10 ? '0' + n : '' + n);
  return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate());
}

function localRecordIdForDate(date) {
  const ids = listRecordIds().filter((id) => id.slice(0, 10) === date);
  if (!ids.length) return null;
  const exact = date + '_15-00';
  if (ids.includes(exact)) return exact;
  const beforeClose = ids.filter((id) => id.slice(11, 16) <= '15:00');
  return beforeClose.length ? beforeClose[beforeClose.length - 1] : ids[ids.length - 1];
}

function localLimitIdForDate(date) {
  const ids = listHourlyLimitIds().filter((id) => id.slice(0, 10) === date);
  if (!ids.length) return null;
  const exact = date + '_15-00';
  if (ids.includes(exact)) return exact;
  return ids[ids.length - 1];
}

function localHistoryQuoteMap(date) {
  const rid = localRecordIdForDate(date);
  const map = new Map();
  let snapshotAt = '';
  if (rid) {
    const rec = readRecord(rid);
    if (rec && Array.isArray(rec.rows)) {
      snapshotAt = rec.capturedAt || rid.replace('_', ' ');
      rec.rows.forEach((r) => {
        const th = String((r && r.thscode) || '').toUpperCase();
        const tk = String((r && (r.ticker || r.code)) || '').trim();
        const info = {
          price: r.price != null && r.price !== '' && Number.isFinite(Number(r.price)) ? Number(r.price) : null,
          changePct: r.changePct != null && r.changePct !== '' && Number.isFinite(Number(r.changePct)) ? Number(r.changePct) : null,
          heat: r.heat != null && r.heat !== '' && Number.isFinite(Number(r.heat)) ? Number(r.heat) : null,
          emRank: r.emRank != null ? r.emRank : null,
          emRankChange: r.emRankChange != null ? r.emRankChange : null,
          source: 'record',
          snapshotId: rid,
          snapshotAt,
        };
        if (th) map.set(th, info);
        if (tk) map.set(tk, info);
      });
    }
  }
  const lid = rid || localLimitIdForDate(date);
  if (lid) {
    const snap = readHourlyLimitSnapshot(lid);
    if (snap) {
      const put = (list, fn) => {
        if (!Array.isArray(list)) return;
        list.forEach((x) => {
          const code = String((x && (x.code || x.ticker)) || '').trim();
          if (!code) return;
          const key = map.has(code) ? code : null;
          const thKey = Array.from(map.keys()).find((k) => k === code || k === code + '.SH' || k === code + '.SZ' || k === code + '.BJ');
          const k2 = key || thKey || code;
          const cur = map.get(k2) || { source: 'limit', snapshotId: lid, snapshotAt: (snap.capturedAt || lid.replace('_', ' ')) };
          fn(cur, x);
          map.set(k2, cur);
        });
      };
      put(snap.limitUp, (cur, x) => {
        const streak = Number(x.streak) || 1;
        cur.limitLabel = streak >= 2 ? streak + '连板' : '涨停';
        cur.limitStreak = streak;
        cur.limitBoardType = x.boardType || '';
        cur.limitReason = x.reason || '';
      });
      put(snap.broken, (cur, x) => {
        if (!cur.limitLabel) {
          cur.limitLabel = '炸板';
          cur.limitReason = x.reason || '';
        }
      });
    }
  }
  return { rid, snapshotAt, map };
}

async function fetchHistoryDayQuote(thscode, date) {
  const key = date + '|' + thscode;
  if (histDayQuoteCache.has(key)) return histDayQuoteCache.get(key);
  const target = new Date(date + 'T00:00:00+08:00').getTime();
  if (!Number.isFinite(target)) return null;
  let out = null;
  try {
    const data = await apiGet(API_HIST_PRICES, {
      thscode,
      interval: '1d',
      start: String(target - 26 * 86400000),
      end: String(target + 2 * 86400000),
    }, cfg.apiKey, 9000);
    const items = ((data && data.item) || [])
      .map((it) => ({ date: ymdFromMsCst(it.date_ms), c: Number(it.close_price) }))
      .filter((x) => x.date && Number.isFinite(x.c) && x.c > 0)
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    const idx = items.findIndex((x) => x.date === date);
    if (idx >= 0) {
      const cur = items[idx];
      const prev = idx > 0 ? items[idx - 1] : null;
      out = {
        price: cur.c,
        changePct: prev && prev.c > 0 ? (cur.c / prev.c - 1) * 100 : null,
        heat: null,
        source: 'kline',
        snapshotId: '',
        snapshotAt: date + ' 收盘',
      };
    }
  } catch (_) {
    out = null;
  }
  histDayQuoteCache.set(key, out);
  if (histDayQuoteCache.size > 4000) histDayQuoteCache.delete(histDayQuoteCache.keys().next().value);
  return out;
}

async function enrichHotHistoryQuotes(date, items) {
  const local = localHistoryQuoteMap(date);
  const tasks = [];
  const result = new Map();
  items.forEach((it) => {
    const th = String(it.thscode || '').toUpperCase();
    const tk = String(it.ticker || '');
    const hit = local.map.get(th) || local.map.get(tk);
    if (hit) { result.set(it.thscode || tk, hit); return; }
    tasks.push({ it, th, tk });
  });
  let cursor = 0;
  const worker = async () => {
    while (cursor < tasks.length) {
      const job = tasks[cursor++];
      const code = job.th || (job.tk ? job.tk + (/^(6|9)/.test(job.tk) ? '.SH' : /^(4|8)/.test(job.tk) ? '.BJ' : '.SZ') : '');
      if (!code) continue;
      const q = await fetchHistoryDayQuote(code, date);
      if (q) result.set(job.it.thscode || job.tk, q);
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, tasks.length) }, worker));
  let recordHits = 0, klineHits = 0;
  const outItems = items.map((it) => {
    const q = result.get(it.thscode || it.ticker);
    const merged = Object.assign({}, it);
    if (q) {
      if (q.price != null) merged.price = q.price;
      if (q.changePct != null) merged.changePct = q.changePct;
      if (q.heat != null) merged.heat = q.heat;
      if (q.emRank != null) merged.emRank = q.emRank;
      if (q.emRankChange != null) merged.emRankChange = q.emRankChange;
      if (q.limitLabel) merged.limitLabel = q.limitLabel;
      if (q.limitStreak != null) merged.limitStreak = q.limitStreak;
      if (q.limitBoardType) merged.limitBoardType = q.limitBoardType;
      if (q.limitReason) merged.limitReason = q.limitReason;
      merged.quoteSource = q.source || '';
      if (q.snapshotId) merged.snapshotId = q.snapshotId;
      if (q.snapshotAt) merged.snapshotAt = q.snapshotAt;
      if (merged.quoteSource === 'record') recordHits++;
      else if (merged.quoteSource === 'kline') klineHits++;
    }
    return merged;
  });
  const quoteSource = recordHits && klineHits ? 'mixed' : recordHits ? 'record' : klineHits ? 'kline' : 'none';
  return {
    items: outItems,
    quoteSource,
    snapshot: local.rid ? { id: local.rid, capturedAt: local.snapshotAt || local.rid.replace('_', ' ') } : null,
  };
}

/* 历史热榜：上游只返回 排名 / 代码 / 名称，日期必须在近 1 年内。
   过去日期结果不可变 → 缓存；今天盘中可能仍会变化 → 不缓存，刷新即取最新 */
async function getHotHistory(date) {
  const cacheable = date < hotHistoryToday();
  if (cacheable && hotHistoryCache.has(date)) return hotHistoryCache.get(date);
  if (hotHistoryPending.has(date)) return hotHistoryPending.get(date);
  const job = (async () => {
    if (!cfg.apiKey) throw new Error('未配置 API Key，请先在设置里填写');
    let data;
    try {
      data = await apiGet(API_HOT_HISTORY, { date }, cfg.apiKey);
    } catch (e) {
      const msg = String((e && e.message) || e);
      if (/one year|within|365|1003/i.test(msg)) throw new Error('只能查看近 1 年内的日期（扶摇 API 限制）');
      throw e;
    }
    const raw = (data && data.item) || [];
    /* 上游偶发返回 30 条但原始 rank 跳号（如 1..9、11..21、23..32），
       这里按原始名次排序后重排为连续展示序号 1..N，避免页面「30 只」却缺 10/22。 */
    const items = raw.map((it, i) => ({
      rawRank: Number(it && it.rank) || i + 1,
      ticker: String((it && it.ticker) || ''),
      thscode: String((it && it.thscode) || ''),
      name: String((it && it.name) || '')
    })).sort((a, b) => a.rawRank - b.rawRank)
      .map((it, i) => ({ rank: i + 1, ticker: it.ticker, thscode: it.thscode, name: it.name }));
    const enriched = await enrichHotHistoryQuotes((data && data.date) || date, items);
    const out = {
      date: (data && data.date) || date,
      date_ms: (data && data.date_ms) || null,
      items: enriched.items,
      quoteSource: enriched.quoteSource,
      snapshot: enriched.snapshot,
    };
    if (cacheable) {
      hotHistoryCache.set(date, out);
      if (hotHistoryCache.size > 400) hotHistoryCache.delete(hotHistoryCache.keys().next().value);
    }
    return out;
  })();
  hotHistoryPending.set(date, job);
  try { return await job; } finally { hotHistoryPending.delete(date); }
}

function normalizeStock(it, i) {
  const h = it.heat ?? it.hot_value ?? it.hot ?? it.score ?? it.value;
  const p = it.price ?? it.last_price ?? it.close_price ?? it.current_price;
  const c = it.changePct ?? it.change_pct ?? it.price_change_ratio_pct ?? it.pct_chg ?? it.change_ratio;
  const thscode = it.thscode || '';
  return {
    rank: it.rank ?? i + 1,
    ticker: it.ticker || '',
    thscode,
    name: it.name || '',
    price: p != null && p !== '' ? parseFloat(p) : null,
    changePct: c != null && c !== '' ? parseFloat(c) : null,
    heat: h != null && h !== '' ? parseFloat(h) : null,
    exchange: thscode.endsWith('.SH') ? '沪' : thscode.endsWith('.SZ') ? '深' : thscode.endsWith('.BJ') ? '北' : '',
  };
}

/* ------------------------------------------------------------------ */
/* 东财人气榜（第二数据源）                                            */
/*   接口只返回 sc（SZ000158/SH600410/BJ920156）、rk 名次、rc/hisRc 变化 */
/*   名称与行情由腾讯批量接口补（只在“东财独有”的股票上才调用）          */
/* ------------------------------------------------------------------ */

function emCodeToStock(sc) {
  const raw = String(sc || '').toUpperCase();
  const pre = raw.slice(0, 2);
  const ticker = raw.replace(/^(SZ|SH|BJ)/, '');
  const suffix = pre === 'SH' ? '.SH' : pre === 'BJ' ? '.BJ' : '.SZ';
  return { ticker, thscode: ticker ? ticker + suffix : '' };
}

async function fetchEmHot() {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const resp = await fetch(EM_HOT_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36',
        Referer: 'https://quote.eastmoney.com/',
      },
      body: EM_HOT_BODY,
      signal: ctrl.signal,
    });
    if (!resp.ok) throw new Error('HTTP ' + resp.status);
    const json = await resp.json();
    if (json.status !== 0 || !Array.isArray(json.data)) throw new Error('返回结构异常');
    return json.data
      .map((it) => {
        const st = emCodeToStock(it.sc);
        return {
          ticker: st.ticker,
          thscode: st.thscode,
          rank: Number(it.rk),
          change: Number(it.rc) || 0,
          hisChange: Number(it.hisRc) || 0,
        };
      })
      .filter((x) => x.ticker && Number.isFinite(x.rank));
  } finally {
    clearTimeout(timer);
  }
}

/** 腾讯批量行情，返回 Map(ticker -> {name, price, changePct}) */
async function fetchTxSnapshot(list) {
  const out = new Map();
  const items = (list || []).filter((x) => x && x.ticker);
  if (!items.length) return out;
  for (let i = 0; i < items.length; i += 50) {
    const batch = items.slice(i, i + 50);
    const q = batch
      .map((x) => {
        const pre = x.thscode && x.thscode.endsWith('.SH') ? 'sh' : x.thscode && x.thscode.endsWith('.BJ') ? 'bj' : 'sz';
        return pre + x.ticker;
      })
      .join(',');
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 10000);
      let buf;
      try {
        const resp = await fetch(TX_QUOTE_URL + q, {
          headers: { Referer: 'https://gu.qq.com/', 'User-Agent': 'Mozilla/5.0' },
          signal: ctrl.signal,
        });
        buf = Buffer.from(await resp.arrayBuffer());
      } finally {
        clearTimeout(timer);
      }
      const text = new TextDecoder('gbk').decode(buf);
      for (const line of text.split(';')) {
        const m = line.match(/v_\w+="([^"]*)"/);
        if (!m) continue;
        const f = m[1].split('~');
        const ticker = f[2];
        if (!ticker) continue;
        out.set(ticker, {
          name: f[1] || '',
          price: f[3] ? parseFloat(f[3]) : null,
          changePct: f[32] ? parseFloat(f[32]) : null,
        });
      }
    } catch (e) {
      log(`  腾讯补名失败（东财独有股票名称可能为空）：${e.message}`);
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* 抓取                                                               */
/* ------------------------------------------------------------------ */

let capturing = false;
let lastError = null;
let consecutiveFailures = 0; // 连续抓取失败计数（成功清零；>=3 时打告警日志，并随 /api/status 输出）
let lastCaptureAt = null;
/** @type {Map<string, number>} hourKey -> 尝试次数 */
const attempts = new Map();
let lastAttemptAt = 0;

async function captureOnce(reason) {
  if (!cfg.apiKey) throw new Error('未配置 API Key');
  const hot = await apiGet(API_HOT, { period: cfg.period || 'hour', limit: String(cfg.limit || 100) }, cfg.apiKey);
  const list = hot && hot.item;
  if (!Array.isArray(list)) throw new Error('热榜返回结构异常');

  const rows = list.slice(0, 100).map(normalizeStock);

  // 快照写盘前 schema 校验：上游结构变化时拒写并隔离原始返回，不落脏数据（阈值 50%，防个别退股误杀）
  const badRows = rows.filter((s) => !Number.isFinite(s.rank) || !s.thscode || !s.name);
  if (!rows.length || badRows.length > rows.length * 0.5) {
    try {
      const qdir = path.join(DATA_DIR, 'quarantine');
      fs.mkdirSync(qdir, { recursive: true });
      fs.writeFileSync(
        path.join(qdir, `hot_${Date.now()}.json`),
        JSON.stringify({ at: nowIso(), error: 'schema 校验未通过', rows: rows.length, badRows: badRows.length, sample: list.slice(0, 3) }),
        'utf8'
      );
    } catch (_) {}
    throw new Error(`快照结构校验未通过（共 ${rows.length} 行，异常 ${badRows.length} 行），原始返回已隔离到 data/quarantine/`);
  }

  const thscodes = rows.map((s) => s.thscode).filter(Boolean).join(',');
  if (thscodes) {
    try {
      const snap = await apiGet(API_SNAP, { thscodes }, cfg.apiKey);
      const snapList = (snap && snap.item) || [];
      const map = new Map(snapList.map((s) => [s.thscode, s]));
      for (const s of rows) {
        const hit = map.get(s.thscode);
        if (hit) {
          if (hit.last_price != null) s.price = hit.last_price;
          if (hit.price_change_ratio_pct != null) s.changePct = hit.price_change_ratio_pct;
        }
      }
    } catch (e) {
      log(`  行情快照失败（涨幅/现价可能为空）：${e.message}`);
    }
  }

  /* 东财人气榜：并入同一条快照。只加 emRank 等字段，不改动 rank（同花顺名次）语义，
     避免走势图 / 导出 / 各端排行逻辑被牵连；东财独有的股票单独放 emExtra。 */
  let emList = null;
  let emError = null;
  try {
    emList = await fetchEmHot();
  } catch (e) {
    emError = e.message;
    log(`  东财热榜失败（不影响主榜落盘）：${e.message}`);
  }
  let emExtra = [];
  if (emList && emList.length) {
    const emMap = new Map(emList.map((x) => [x.ticker, x]));
    const thsTickers = new Set(rows.map((s) => s.ticker));
    for (const s of rows) {
      const e = emMap.get(s.ticker);
      s.emRank = e ? e.rank : null;
      s.emRankChange = e ? e.change : null;
      s.emHisChange = e ? e.hisChange : null;
    }
    const extras = emList.filter((x) => !thsTickers.has(x.ticker));
    if (extras.length) {
      try {
        const qs = await fetchTxSnapshot(extras);
        emExtra = extras
          .map((x) => {
            const q = qs.get(x.ticker) || {};
            return {
              ticker: x.ticker,
              thscode: x.thscode,
              name: q.name || '',
              price: q.price != null ? q.price : null,
              changePct: q.changePct != null ? q.changePct : null,
              heat: null,
              rank: null,
              emRank: x.rank,
              emRankChange: x.change,
              emHisChange: x.hisChange,
              exchange: x.thscode.endsWith('.SH') ? '沪' : x.thscode.endsWith('.BJ') ? '北' : '深',
              from: 'em',
            };
          })
          .filter((x) => x.name);
      } catch (e) {
        log(`  东财独有股票补名失败：${e.message}`);
      }
    }
  }

  const now = new Date();
  // 自动抓取（hourly/retry/catchup）ID 归一整点槽位，消除抖动/重试造成的分钟漂移；手动抓取保留实际时刻
  const id = (reason === 'manual')
    ? `${dateKey(now)}_${pad(now.getHours())}-${pad(now.getMinutes())}`
    : `${dateKey(now)}_${pad(now.getHours())}-00`;
  const record = {
    id,
    sheetName: id,
    capturedAt: `${dateKey(now)} ${timeStr(now)}`,
    capturedAtIso: now.toISOString(),
    reason: reason || 'hourly',
    count: rows.length,
    rows,
    /* 东财第二数据源（老记录没有这两个字段，前端按「—」兼容） */
    emMeta: {
      at: `${dateKey(now)} ${timeStr(now)}`,
      count: emList ? emList.length : 0,
      error: emError,
    },
    emExtra,
  };

  const file = recordFilePath(id);
  if (!file) throw new Error('非法记录 ID');
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(record), 'utf8');
  fs.renameSync(tmp, file);

  recordIds.add(id);
  recordedHours.add(hourKey(now));
  rememberRecordSummary(id, record);
  attempts.delete(hourKey(now));
  lastCaptureAt = record.capturedAt;
  lastError = null;
  log(`✅ 抓取成功 ${id}（${rows.length} 只 + 东财 ${emList ? emList.length : 0} 只，${reason || 'hourly'}）`);
  /* 同一时刻顺手落一份时点连板快照（涨停/炸板/跌停/情绪/题材/天梯）。
     失败不影响热榜：这一档读取时仍走收盘池过滤/补漏的兜底口径。 */
  try {
    await captureHourlyLimit(id);
  } catch (e) {
    log(`⚠️ 时点连板记录失败（${id}，不影响热榜；该档回退收盘池估算）：${e.message}`);
  }
  return record;
}

/* ------------------------------------------------------------------ */
/* 连板情绪（东方财富公开接口，不依赖扶摇 API Key）                     */
/* ------------------------------------------------------------------ */

const LIMIT_KEEP_DAYS = 3650;
const LIMIT_PREVIEW_TTL = 3 * 60 * 1000;
let latestLimit = null;
let lastLimitError = null;
let limitCapturing = false;
let limitPreviewCache = null;
let limitPreviewInflight = null;

function limitIdFor(d) {
  return `${dateKey(d)}_${pad(d.getHours())}-${pad(d.getMinutes())}`;
}

function limitFilePath(id) {
  if (!/^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}$/.test(id)) return null;
  return path.join(LIMIT_DIR, id + '.json');
}

function listLimitIds() {
  try {
    return fs
      .readdirSync(LIMIT_DIR)
      .filter((f) => /^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}\.json$/.test(f))
      .map((f) => f.slice(0, -5))
      .sort();
  } catch {
    return [];
  }
}

function readLimit(id) {
  const file = limitFilePath(id);
  if (!file || !fs.existsSync(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function saveLimitSnapshot(snap, id) {
  const file = limitFilePath(id);
  if (!file) throw new Error('非法快照 ID');
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(snap), 'utf8');
  fs.renameSync(tmp, file);
  return file;
}

/* 时点连板快照：每小时热榜落盘后，同一时刻再抓一份完整的连板/情绪快照，
   以同一个记录 id 存到 data\limit-hourly\<记录id>.json.gz（gzip 省空间）。
   这样每一档都有当时的真实涨停池、炸板池、跌停池、情绪与题材，不用再拿收盘池倒推。
   旧目录 data\limit 仍只放每个交易日 15:05 的收盘快照，不把情绪页历史曲线搅乱。 */
const LIMIT_HOURLY_KEEP_DAYS = 400;
function hourlyLimitPath(id) {
  if (!/^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}$/.test(String(id || ''))) return null;
  return path.join(LIMIT_HOURLY_DIR, id + '.json.gz');
}
function saveHourlyLimitSnapshot(snap, id) {
  const file = hourlyLimitPath(id);
  if (!file) throw new Error('非法时点快照 ID');
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, zlib.gzipSync(Buffer.from(JSON.stringify(snap), 'utf8'), { level: 6 }));
  fs.renameSync(tmp, file);
  return file;
}
function readHourlyLimitSnapshot(id) {
  const file = hourlyLimitPath(id);
  if (!file || !fs.existsSync(file)) return null;
  try {
    return JSON.parse(zlib.gunzipSync(fs.readFileSync(file)).toString('utf8'));
  } catch (_) {
    return null;
  }
}
function listHourlyLimitIds() {
  try {
    return fs
      .readdirSync(LIMIT_HOURLY_DIR)
      .filter((f) => /^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}\.json\.gz$/.test(f))
      .map((f) => f.slice(0, -8))
      .sort();
  } catch (_) {
    return [];
  }
}
function pruneOldHourlyLimits() {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - LIMIT_HOURLY_KEEP_DAYS);
  const cutoffKey = dateKey(cutoff);
  let removed = 0;
  for (const id of listHourlyLimitIds()) {
    if (id.slice(0, 10) < cutoffKey) {
      try {
        fs.unlinkSync(hourlyLimitPath(id));
        removed += 1;
      } catch (_) {}
    }
  }
  return removed;
}
function limitDayFromYmd(td) {
  const s = String(td || '').replace(/\D/g, '');
  return /^\d{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : '';
}

function loadLatestLimit() {
  const ids = listLimitIds();
  for (let i = ids.length - 1; i >= 0; i--) {
    const snap = readLimit(ids[i]);
    if (snap) {
      /* 题材口径随时会调（同义归一、截断条数），落盘的 themes 是抓取当时算的，
         直接返回会一直用旧口径。这里用当前规则拿 limitUp 的 reason 重算一遍。 */
      if (snap.sentiment && Array.isArray(snap.limitUp)) {
        const t = limitPool.themesOf(snap.limitUp);
        snap.sentiment.themes = t.themes;
        snap.sentiment.themeCovered = t.themeCovered;
      }
      latestLimit = snap;
      return snap;
    }
  }
  return null;
}

/* 某一档记录对应的涨停池必须按「那一档时点」取：
   - 盘前档（00:00~09:29）行情仍是上一交易日收盘价，要用上一交易日的涨停池；
   - 盘中/收盘档用当天收盘池，再用这一档自身的涨跌幅过滤（未涨停不显示）与补漏
     （盘中封板后炸板、收盘池里没有的票，用上一交易日连板数 +1）。
   否则 12-11 05:00 会拿 12-11 收盘池去配 12-10 收盘价，出现 26 只涨停票显示「—」、
   已有票板数整体多 1 板。 */
function limitPctForQuote(code, name) {
  const c = String(code || '');
  const n = String(name || '').replace(/\s+/g, '');
  if (/^(300|301|688|689)/.test(c)) return 20;
  if (/^(4|8|92)/.test(c)) return 30;
  if (/ST/i.test(n)) return 5;
  return 10;
}
function isLimitUpQuote(row) {
  if (!row) return false;
  const chg = Number(row.changePct);
  if (!Number.isFinite(chg)) return false;
  const name = String(row.name || '').replace(/\s+/g, '');
  if (/^[NC]/.test(name)) return false;
  const lim = limitPctForQuote(row.ticker, name);
  const tol = lim >= 30 ? 0.8 : 0.45;
  return chg >= lim - tol && chg <= lim + tol;
}
function limitSnapshotMap(snap) {
  const map = {};
  ((snap && snap.limitUp) || []).forEach((x) => {
    if (!x || !x.code) return;
    map[String(x.code)] = {
      streak: x.streak || 1,
      reason: x.reason || '',
      name: x.name || '',
      statLabel: x.statDays && x.statBoards ? x.statDays + '天' + x.statBoards + '板' : '',
      firstSealAt: x.firstSealAt || '',
      breakCount: x.breakCount || 0,
    };
  });
  return map;
}
function prevLimitSidBefore(ids, sid) {
  const day = String(sid || '').slice(0, 10);
  for (let i = ids.length - 1; i >= 0; i--) {
    if (ids[i].slice(0, 10) < day) return ids[i];
  }
  return '';
}
function findLatestLimitSid(ids, day) {
  for (let i = ids.length - 1; i >= 0; i--) {
    if (ids[i].slice(0, 10) <= day) return ids[i];
  }
  return '';
}
function limitInferredEntry(row, streak) {
  return {
    streak: streak || 1,
    reason: '',
    name: row.name || '',
    statLabel: '',
    firstSealAt: '',
    breakCount: 0,
    inferred: true,
  };
}

/* ---------- 缺失涨停池快照的交易日：用同花顺历史涨停池回补连板 ----------
   背景：data/limit 只保留了部分天（例如 2026-11-23 一整天都没有快照）。
   以前会误把 11-20 的旧池套到 11-23，导致好当家等票的连板数少一天。
   这里按本地交易日历（data/minute/000300.SH 的日期文件）判断是否真交易日，
   再用同花顺历史池逐日回看连续在池天数得到精确连板数；结果缓存到 data/limit-fallback。 */
let limitTradeDayCache = { at: 0, list: [] };
const limitFallbackMem = new Map();
const limitFallbackPending = new Map();

function tradingDayKeys() {
  if (Date.now() - limitTradeDayCache.at < 10 * 60 * 1000 && limitTradeDayCache.list.length) {
    return limitTradeDayCache.list;
  }
  let list = [];
  for (const sym of ['000300.SH', '000001.SH', '600410.SH']) {
    try {
      const dir = path.join(DATA_DIR, 'minute', sym);
      list = fs.readdirSync(dir)
        .filter((n) => /^\d{8}\.json$/.test(n))
        .map((n) => n.slice(0, 8))
        .sort();
      if (list.length) break;
    } catch (_) {}
  }
  limitTradeDayCache = { at: Date.now(), list };
  return list;
}
function isTradingDayKey(day) {
  const ymd = String(day || '').replace(/\D/g, '');
  if (!/^\d{8}$/.test(ymd)) return false;
  const list = tradingDayKeys();
  if (list.length) return list.indexOf(ymd) >= 0;
  const wd = new Date(Number(ymd.slice(0, 4)), Number(ymd.slice(4, 6)) - 1, Number(ymd.slice(6, 8))).getDay();
  return wd >= 1 && wd <= 5;
}
function prevTradingDayKey(day) {
  const ymd = String(day || '').replace(/\D/g, '');
  if (!/^\d{8}$/.test(ymd)) return '';
  const list = tradingDayKeys();
  if (list.length) {
    let prev = '';
    for (let i = 0; i < list.length; i++) {
      if (list[i] < ymd) prev = list[i];
      else break;
    }
    if (prev) return prev.slice(0, 4) + '-' + prev.slice(4, 6) + '-' + prev.slice(6, 8);
  }
  const d = new Date(Number(ymd.slice(0, 4)), Number(ymd.slice(4, 6)) - 1, Number(ymd.slice(6, 8)));
  for (let i = 0; i < 15; i++) {
    d.setDate(d.getDate() - 1);
    const wd = d.getDay();
    if (wd >= 1 && wd <= 5) {
      return String(d.getFullYear()) + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }
  }
  return '';
}
function prevTradingYmds(ymd, count) {
  const out = [];
  const list = tradingDayKeys();
  const idx = list.indexOf(ymd);
  if (idx >= 0) {
    for (let i = idx - 1; i >= 0 && out.length < count; i--) out.push(list[i]);
    return out;
  }
  const d = new Date(Number(ymd.slice(0, 4)), Number(ymd.slice(4, 6)) - 1, Number(ymd.slice(6, 8)));
  while (out.length < count) {
    d.setDate(d.getDate() - 1);
    const wd = d.getDay();
    if (wd < 1 || wd > 5) continue;
    out.push(String(d.getFullYear()) + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0'));
  }
  return out;
}
function limitFallbackFile(day) {
  return path.join(LIMIT_FALLBACK_DIR, day + '.json');
}
function readLimitFallbackDisk(day) {
  try {
    const j = JSON.parse(fs.readFileSync(limitFallbackFile(day), 'utf8'));
    if (j && j.ok && j.v === 1 && j.map) return j;
  } catch (_) {}
  return null;
}
async function getLimitFallbackForDay(day) {
  const hit = limitFallbackMem.get(day);
  if (hit && (hit.data || Date.now() - hit.ts < 60 * 1000)) return hit.data;
  const disk = readLimitFallbackDisk(day);
  if (disk) {
    limitFallbackMem.set(day, { ts: Date.now(), data: disk });
    return disk;
  }
  if (limitFallbackPending.has(day)) return limitFallbackPending.get(day);
  const job = (async () => {
    const ymd = day.replace(/-/g, '');
    try {
      const todayPool = await limitPool.fetchThsHistoryPool(ymd);
      if (!todayPool.length) return null;
      let maxB = 1;
      todayPool.forEach((it) => { if (it.maxStreak > maxB) maxB = it.maxStreak; });
      maxB = Math.max(1, Math.min(12, maxB));
      /* 多取一天，保证昨日池也能算出各自的连板，供盘中/炸板票补漏 */
      const prevYmds = prevTradingYmds(ymd, Math.min(12, maxB + (todayPool.length ? 1 : 0)));
      const prevPools = [];
      for (const py of prevYmds) {
        try {
          prevPools.push(await limitPool.fetchThsHistoryPool(py));
        } catch (_) {
          break;
        }
      }
      const sets = [new Set(todayPool.map((x) => x.code))];
      prevPools.forEach((list) => sets.push(new Set(list.map((x) => x.code))));
      const toEntry = (it, streak) => ({
        streak,
        reason: it.reason || '',
        name: it.name || '',
        statLabel: it.statLabel || '',
        firstSealAt: it.firstSealAt || '',
        breakCount: it.breakCount || 0,
        source: 'ths-history',
      });
      const map = {};
      todayPool.forEach((it) => {
        let st = 1;
        for (let k = 1; k < sets.length; k++) {
          if (sets[k].has(it.code)) st++;
          else break;
        }
        map[it.code] = toEntry(it, st);
      });
      const prevMap = {};
      if (prevPools.length) {
        prevPools[0].forEach((it) => {
          let st = 1;
          for (let k = 2; k < sets.length; k++) {
            if (sets[k].has(it.code)) st++;
            else break;
          }
          prevMap[it.code] = toEntry(it, st);
        });
      }
      const payload = {
        v: 1, ok: true, date: day, tradeDate: ymd, from: day, sid: 'ths-' + ymd,
        count: Object.keys(map).length, map, prevMap, source: 'ths-history',
      };
      try {
        fs.mkdirSync(LIMIT_FALLBACK_DIR, { recursive: true });
        fs.writeFileSync(limitFallbackFile(day), JSON.stringify(payload));
      } catch (_) {}
      return payload;
    } catch (e) {
      log(`连板历史回补失败 ${day}: ${e && e.message || e}`);
      return null;
    }
  })();
  limitFallbackPending.set(day, job);
  try {
    const data = await job;
    limitFallbackMem.set(day, { ts: Date.now(), data });
    return data;
  } finally {
    limitFallbackPending.delete(day);
  }
}

async function buildLimitDayForRecord(recordId) {
  const rec = readRecord(recordId);
  const day = recordId.slice(0, 10);
  const hh = parseInt(recordId.slice(11, 13), 10) || 0;
  const mm = parseInt(recordId.slice(14, 16), 10) || 0;
  const mins = hh * 60 + mm;
  const preOpen = mins < 9 * 60 + 30;
  const phase = preOpen ? 'preopen' : mins < 15 * 60 ? 'intraday' : 'close';
  /* 优先用与这一档同一时刻落盘的时点快照（真实当时池子，不靠收盘池倒推）。
     盘前档只认 tradeDate < 记录日期（盘前接口若误返回当天早盘池则拒用，回退上一交易日收盘池）。 */
  const exactSnap = readHourlyLimitSnapshot(recordId);
  const exactDay = exactSnap ? limitDayFromYmd(exactSnap.tradeDate) : '';
  if (exactSnap && Array.isArray(exactSnap.limitUp) && exactSnap.limitUp.length && exactDay &&
      (preOpen ? exactDay < day : exactDay <= day)) {
    const exactMap = limitSnapshotMap(exactSnap);
    return {
      ok: true, date: day, sid: recordId, from: exactDay, tradeDate: exactSnap.tradeDate || '',
      count: Object.keys(exactMap).length, map: exactMap, recordId, mode: phase, inferred: 0, exact: true,
    };
  }
  const ids = listLimitIds();
  let baseSid = '';
  if (preOpen) {
    for (let i = ids.length - 1; i >= 0; i--) {
      if (ids[i].slice(0, 10) < day) { baseSid = ids[i]; break; }
    }
  } else {
    baseSid = findLatestLimitSid(ids, day);
  }
  const empty = { ok: true, date: day, sid: '', from: '', tradeDate: '', count: 0, map: {}, recordId, mode: phase, inferred: 0 };
  const baseDay = baseSid ? baseSid.slice(0, 10) : '';
  const now = new Date();
  const isToday = dateKey(now) === day;
  const wd = new Date(day + 'T00:00:00').getDay();
  const liveTrading = !preOpen && isToday && wd >= 1 && wd <= 5 && mins >= 9 * 60 + 30 && baseDay < day;
  const rows = rec ? (Array.isArray(rec.rows) ? rec.rows : []).concat(Array.isArray(rec.emExtra) ? rec.emExtra : []) : [];

  /* 这一档是交易日，但本地没有当天涨停池快照（如 2026-11-23）：走同花顺历史池回补，
     绝不能套用上一交易日的旧池（会把二板算成首板）。今日盘中不拦 liveTrading。 */
  if (!preOpen && !liveTrading && day && baseDay !== day && isTradingDayKey(day)) {
    const fb = await getLimitFallbackForDay(day);
    if (!fb) {
      return Object.assign({}, empty, { source: 'ths-history', fallbackError: true });
    }
    const prevMapFb = fb.prevMap || {};
    let mapFb = Object.assign({}, fb.map || {});
    let inferredFb = 0;
    if (rows.length) {
      rows.forEach((row) => {
        const code = String((row && row.ticker) || '');
        if (!code) return;
        if (row.changePct == null || !Number.isFinite(Number(row.changePct))) return;
        if (isLimitUpQuote(row)) {
          if (!mapFb[code]) {
            const ps = prevMapFb[code] ? (prevMapFb[code].streak || 1) : 0;
            mapFb[code] = limitInferredEntry(row, ps + 1);
            inferredFb++;
          }
        } else {
          delete mapFb[code];
        }
      });
    }
    return {
      ok: true, date: day,
      sid: fb.sid || ('ths-' + day.replace(/-/g, '')),
      from: day,
      tradeDate: fb.tradeDate || day.replace(/-/g, ''),
      count: Object.keys(mapFb).length,
      map: mapFb,
      recordId,
      mode: phase,
      inferred: inferredFb,
      source: 'ths-history',
    };
  }
  if (!baseSid) {
    /* 本地最早一条涨停快照之前（如 2026-10 月）或盘前/周末：用上一交易日历史池补 */
    const prevKey = prevTradingDayKey(day);
    const fbPrev = prevKey ? await getLimitFallbackForDay(prevKey) : null;
    if (fbPrev) {
      const baseMapPrev = fbPrev.map || {};
      const prevMapPrev = fbPrev.prevMap || {};
      let mapPrev = {};
      let infPrev = 0;
      if (preOpen || !isTradingDayKey(day)) {
        mapPrev = Object.assign({}, baseMapPrev);
        rows.forEach((row) => {
          const code = String((row && row.ticker) || '');
          if (!code) return;
          if (row.changePct == null || !Number.isFinite(Number(row.changePct))) return;
          if (isLimitUpQuote(row)) {
            if (!mapPrev[code]) {
              const ps = prevMapPrev[code] ? (prevMapPrev[code].streak || 1) : 0;
              mapPrev[code] = limitInferredEntry(row, ps + 1);
              infPrev++;
            }
          } else {
            delete mapPrev[code];
          }
        });
      } else if (liveTrading) {
        rows.forEach((row) => {
          const code = String((row && row.ticker) || '');
          if (!code || !isLimitUpQuote(row)) return;
          const ps = baseMapPrev[code] ? (baseMapPrev[code].streak || 1) : 0;
          mapPrev[code] = limitInferredEntry(row, ps + 1);
          infPrev++;
        });
      }
      return {
        ok: true, date: day,
        sid: fbPrev.sid || '',
        from: fbPrev.date || prevKey,
        tradeDate: fbPrev.tradeDate || prevKey.replace(/-/g, ''),
        count: Object.keys(mapPrev).length, map: mapPrev,
        recordId, mode: phase, inferred: infPrev, source: 'ths-history',
      };
    }
    return empty;
  }
  const snap = readLimit(baseSid);
  if (!snap) return empty;
  const baseMap = limitSnapshotMap(snap);
  const prevSid = prevLimitSidBefore(ids, baseSid);
  const prevSnap = prevSid ? readLimit(prevSid) : null;
  const prevMap = prevSnap ? limitSnapshotMap(prevSnap) : {};
  let map = {};
  let inferred = 0;

  if (preOpen) {
    map = Object.assign({}, baseMap);
    rows.forEach((row) => {
      const code = String((row && row.ticker) || '');
      if (!code) return;
      if (isLimitUpQuote(row)) {
        if (!map[code]) {
          const ps = prevMap[code] ? (prevMap[code].streak || 1) : 0;
          map[code] = limitInferredEntry(row, ps + 1);
          inferred++;
        }
      } else if (row.changePct != null && Number.isFinite(Number(row.changePct))) {
        delete map[code];
      }
    });
  } else {
    if (!rows.length) {
      map = Object.assign({}, baseMap);
    } else if (baseDay === day) {
      map = Object.assign({}, baseMap);
      rows.forEach((row) => {
        const code = String((row && row.ticker) || '');
        if (!code) return;
        if (row.changePct == null || !Number.isFinite(Number(row.changePct))) return;
        if (isLimitUpQuote(row)) {
          if (!map[code]) {
            const ps = prevMap[code] ? (prevMap[code].streak || 1) : 0;
            map[code] = limitInferredEntry(row, ps + 1);
            inferred++;
          }
        } else {
          delete map[code];
        }
      });
    } else if (liveTrading) {
      /* 今天收盘快照还没落盘（盘中或 15:05 前）：上一交易日连板数 +1 */
      rows.forEach((row) => {
        const code = String((row && row.ticker) || '');
        if (!code || !isLimitUpQuote(row)) return;
        const ps = baseMap[code] ? (baseMap[code].streak || 1) : 0;
        map[code] = limitInferredEntry(row, ps + 1);
        inferred++;
      });
    } else {
      /* 周末/节假日：该档行情仍是 base 日收盘价，直接按 base 池对应 */
      rows.forEach((row) => {
        const code = String((row && row.ticker) || '');
        if (!code || !isLimitUpQuote(row)) return;
        if (baseMap[code]) map[code] = baseMap[code];
        else {
          const ps = prevMap[code] ? (prevMap[code].streak || 1) : 0;
          map[code] = limitInferredEntry(row, ps + 1);
          inferred++;
        }
      });
    }
  }

  return {
    ok: true,
    date: day,
    sid: baseSid,
    from: baseDay,
    tradeDate: snap.tradeDate || '',
    count: Object.keys(map).length,
    map,
    recordId,
    mode: phase,
    inferred,
  };
}

function pruneOldLimits() {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - LIMIT_KEEP_DAYS);
  const cutoffKey = dateKey(cutoff);
  let removed = 0;
  for (const id of listLimitIds()) {
    if (id.slice(0, 10) < cutoffKey) {
      try {
        fs.unlinkSync(limitFilePath(id));
        removed += 1;
      } catch (_) {}
    }
  }
  return removed;
}

// 连板情绪保存策略：只在「交易日 15:05 收盘后」落盘一条；其他时间只查看不保存。
// 交易日判断不靠 hardcoded 日历，而用快照自身的 tradeDate/staleDays
// （东财节假日会回退到最近交易日，此时 staleDays>0、tradeDate≠今天，即非交易日）。
const LIMIT_CLOSE_HH = 15;
const LIMIT_CLOSE_MM = 5;
const LIMIT_CLOSE_WINDOW_END = 16 * 60; // 收盘保存窗口 15:05~15:59，容忍调度延迟

function isLimitCloseWindow(d) {
  const m = d.getHours() * 60 + d.getMinutes();
  return m >= LIMIT_CLOSE_HH * 60 + LIMIT_CLOSE_MM && m < LIMIT_CLOSE_WINDOW_END;
}
function snapIsTodayTradeDay(snap, d) {
  const td = String((snap && snap.tradeDate) || '').replace(/-/g, '');
  const today = dateKey(d).replace(/-/g, '');
  // staleDays 是按毫秒差 round 得出的，当天 12 点后就会变成 1，不能用来判断今天是否交易日；
  // 交易日只认快照 tradeDate 是否等于今天（节假日东财会回退到旧交易日，td 自然不等）。
  return td === today;
}

/** 抓取连板情绪。
 *  reason='close'（收盘自动）：仅当今天是交易日才落盘，id 固定 <日期>_15-05。
 *  reason='preview'（其他时间查看/手动刷新）：只抓来看，不落盘、不覆盖 latestLimit。
 */
async function captureLimit(reason) {
  if (limitCapturing) return { ok: false, error: '连板数据正在抓取中' };
  limitCapturing = true;
  try {
    const snap = await limitPool.fetchSnapshot(new Date());
    const nd = new Date();
    const m = snap.sentiment || {};
    const tradeDay = snapIsTodayTradeDay(snap, nd);

    // 预览模式（其他时间查看）：只返回数据，不保存
    if (reason !== 'close') {
      return { ok: true, preview: true, sentiment: m, snapshot: snap, tradeDay,
        note: tradeDay ? '非收盘时段，仅预览未保存' : '当前非交易日数据，仅预览未保存' };
    }

    // 收盘模式：非交易日不保存
    if (!tradeDay) {
      log(`📊 连板情绪：今日非交易日（tradeDate=${snap.tradeDate}），跳过收盘保存`);
      return { ok: true, skipped: true, reason: '非交易日', sentiment: m };
    }
    const id = `${dateKey(nd)}_${LIMIT_CLOSE_HH}-${pad(LIMIT_CLOSE_MM)}`;
    if (readLimit(id)) {
      return { ok: true, skipped: true, reason: '今日收盘快照已保存', id, sentiment: m };
    }
    snap.id = id;
    snap.reason = 'close';
    saveLimitSnapshot(snap, id);
    latestLimit = snap;
    lastLimitError = null;
    const pruned = pruneOldLimits();
    log(
      `📊 连板情绪收盘 ${id}：涨停 ${m.limitUp || 0} · 跌停 ${m.limitDown || 0} · 炸板 ${m.brokenCount || 0}` +
        `（${m.brokenRate || 0}%） · 最高 ${m.maxStreak || 0} 板 · 溢价 ${m.premium == null ? '—' : m.premium + '%'}` +
        ` · 情绪 ${m.score || 0}(${m.level || '—'})`
    );
    return { ok: true, id, sentiment: m, pruned };
  } catch (e) {
    lastLimitError = e.message;
    log(`⚠️ 连板数据抓取失败（不影响热榜记录）：${e.message}`);
    return { ok: false, error: e.message };
  } finally {
    limitCapturing = false;
  }
}

/* 连板实时预览：连板/排名/高频页都会来要一份当前映射，3 分钟内复用同一份结果，
   并发请求共用同一个在途抓取，避免每次切页都打一遍上游或互相抢占 limitCapturing。 */
async function captureLimitPreview() {
  if (limitPreviewCache && Date.now() - limitPreviewCache.at < LIMIT_PREVIEW_TTL) {
    return Object.assign({}, limitPreviewCache.result, { cached: true });
  }
  if (limitPreviewInflight) return limitPreviewInflight;
  limitPreviewInflight = captureLimit('preview').then((r) => {
    if (r && r.ok) limitPreviewCache = { at: Date.now(), result: r };
    return r;
  }).finally(() => { limitPreviewInflight = null; });
  return limitPreviewInflight;
}

/* 抓一份与热榜记录同 id 的时点连板快照（data\limit-hourly\）。15 秒超时，
   不拖死热榜调度；内容包含涨停池（含连板/原因/封单/首封/炸板次数）、炸板池、跌停池、
   情绪指标、连板天梯、晋级率、溢价、题材与行业分布。 */
async function captureHourlyLimit(recordId) {
  let timer = null;
  try {
    /* 一次失败就永久缺失这一档的精确连板（历史不可补），所以多给一次机会；
       两次都失败才回退收盘池估算口径。 */
    const attempt = async () => {
      let t = null;
      try {
        const timeout = new Promise((_, rej) => {
          t = setTimeout(() => rej(new Error('时点涨停池抓取超时 15s')), 15000);
        });
        return await Promise.race([limitPool.fetchSnapshot(new Date()), timeout]);
      } finally {
        if (t) clearTimeout(t);
      }
    };
    let snap = null;
    let lastErr = null;
    for (let i = 0; i < 2 && !snap; i++) {
      try {
        snap = await attempt();
      } catch (e) {
        lastErr = e;
        if (i === 0) {
          log(`↻ 时点连板失败，2.5s 后重试一次（${recordId}）：${e.message}`);
          await new Promise((r) => setTimeout(r, 2500));
        }
      }
    }
    if (!snap) throw lastErr || new Error('时点涨停池抓取失败');
    snap.id = recordId;
    snap.reason = 'hourly-record';
    snap.recordId = recordId;
    saveHourlyLimitSnapshot(snap, recordId);
    pruneOldHourlyLimits();
    const m = snap.sentiment || {};
    log(
      `🧩 时点连板 ${recordId}：涨停 ${(snap.limitUp || []).length} · 炸板 ${(snap.broken || []).length} · 跌停 ${(snap.down || []).length}` +
        ` · 最高 ${m.maxStreak || 0} 板 · 情绪 ${m.score || 0}`
    );
    return {
      ok: true, id: recordId,
      limitUp: (snap.limitUp || []).length, broken: (snap.broken || []).length, down: (snap.down || []).length,
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// 已保存收盘快照的交易日（启动时从磁盘推断，避免重复保存）
const limitClosedDays = new Set(
  listLimitIds().filter((id) => /_\d{2}-05$/.test(id)).map((id) => id.slice(0, 10))
);

// 收盘调度：由 tick() 每 30 秒调用；只在交易日 15:05~15:59 窗口内落盘一次
async function maybeCaptureLimitClose() {
  const now = new Date();
  const day = dateKey(now);
  if (!isLimitCloseWindow(now)) return;
  if (limitClosedDays.has(day)) return;
  if (limitCapturing) return;
  const r = await captureLimit('close');
  if (r.ok && r.id) limitClosedDays.add(day);
}

/** 情绪时间序列（用于走势曲线），返回最近 limit 条 */
function limitSeries(limit = 240) {
  const ids = listLimitIds();
  const out = [];
  for (let i = Math.max(0, ids.length - limit); i < ids.length; i++) {
    const s = readLimit(ids[i]);
    if (!s || !s.sentiment) continue;
    out.push({
      id: ids[i],
      at: s.capturedAt,
      limitUp: s.sentiment.limitUp,
      limitDown: s.sentiment.limitDown,
      brokenRate: s.sentiment.brokenRate,
      maxStreak: s.sentiment.maxStreak,
      promotionRate: s.sentiment.promotionRate,
      premium: s.sentiment.premium,
      score: s.sentiment.score,
      level: s.sentiment.level,
    });
  }
  return out;
}

async function runCapture(reason) {
  if (capturing) return { ok: false, error: '正在抓取中' };
  if (!cfg.apiKey) return { ok: false, error: '未配置 API Key' };
  capturing = true;
  lastAttemptAt = Date.now();
  const hk = hourKey(new Date());
  attempts.set(hk, (attempts.get(hk) || 0) + 1);
  try {
    const rec = await captureOnce(reason);
    // 连板情绪已改为独立的收盘调度（每交易日 15:05），不再跟随热榜每小时抓取
    consecutiveFailures = 0;
    return {
      ok: true,
      record: { id: rec.id, capturedAt: rec.capturedAt, count: rec.count },
    };
  } catch (e) {
    lastError = e.message;
    consecutiveFailures += 1;
    if (consecutiveFailures >= 3) log(`[告警] 已连续 ${consecutiveFailures} 次抓取失败，请检查网络 / API Key / 上游接口（总览状态卡可见 lastError）`);
    log(`❌ 抓取失败（${reason || 'hourly'}）：${e.message}`);
    return { ok: false, error: e.message };
  } finally {
    capturing = false;
  }
}

/* ------------------------------------------------------------------ */
/* 调度：每小时整点，错过的整点在启动/唤醒后补抓一次                    */
/* ------------------------------------------------------------------ */

function computeNextCaptureAt() {
  const now = new Date();
  const next = new Date(now);
  next.setHours(now.getHours() + 1, 0, 2, 0);
  return next;
}

// 本机抖动盐：同一整点每台机器抖动不同，避免全网同一分钟硬撞上游
const JITTER_SALT = Math.floor(Math.random() * 1e9);
function jitterSec(hk, tried) {
  let h = 0;
  const s = hk + '#' + (tried || 0) + '#' + JITTER_SALT;
  for (let i = 0; i < s.length; i++) h = ((h * 31) + s.charCodeAt(i)) >>> 0;
  return h % 101; // 0~100 秒
}

let nextCaptureAt = computeNextCaptureAt();

// 整点后多少分钟内算「正常整点抓取」；超出这个窗口再抓就属于「补抓」
const ONTIME_WINDOW_MIN = 5;

/* ------------------------------------------------------------------ */
/* 每日自动备份                                                       */
/* 原始抓取数据不可再生（历史热榜/收盘池/时点快照丢了就补不回来），      */
/* 每天打一个 tar.gz 留在 data\backups，保留 500 份（约 500 天）。      */
/* ------------------------------------------------------------------ */
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const BACKUP_DEFAULT_KEEP = 500;
function daysValue(v, fallback) {
  if (v === null || v === undefined || v === '') return fallback;
  const n = Number(String(v).trim());
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < 1) return fallback;
  return Math.floor(Math.min(n, Number.MAX_SAFE_INTEGER));
}
function backupKeepDays() {
  return daysValue(cfg.backupKeepDays, BACKUP_DEFAULT_KEEP);
}
function minuteKeepDays() {
  return daysValue(cfg.minuteKeepDays, 60);
}
const BACKUP_PARTS = ['records', 'limit', 'limit-hourly', 'concepts', 'config.json'];
let backupRunning = false;

function listBackups() {
  try {
    return fs.readdirSync(BACKUP_DIR)
      .filter((n) => /^fuyao-\d{4}-\d{2}-\d{2}\.tar\.gz$/.test(n))
      .sort();
  } catch (_) { return []; }
}

function backupStatus() {
  const list = listBackups();
  const last = list[list.length - 1] || null;
  let size = 0;
  if (last) { try { size = fs.statSync(path.join(BACKUP_DIR, last)).size; } catch (_) {} }
  return { count: list.length, last, lastSizeMB: Number((size / 1048576).toFixed(1)), keep: backupKeepDays() };
}

function pruneBackups() {
  const list = listBackups();
  const keep = backupKeepDays();
  const extra = list.length - keep;
  for (let i = 0; i < extra; i++) {
    try {
      fs.unlinkSync(path.join(BACKUP_DIR, list[i]));
      log(`🧹 清理旧备份 ${list[i]}`);
    } catch (_) {}
  }
}

function startBackup(now = new Date()) {
  if (backupRunning || process.platform !== 'win32') return false;
  const name = `fuyao-${dateKey(now)}.tar.gz`;
  if (listBackups().includes(name)) return false;
  const tar = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
  if (!fs.existsSync(tar)) { log('⚠️ 未找到 tar.exe，跳过今日备份'); return false; }
  const parts = BACKUP_PARTS.filter((p) => fs.existsSync(path.join(DATA_DIR, p)));
  if (!parts.length) return false;
  try { fs.mkdirSync(BACKUP_DIR, { recursive: true }); } catch (_) {}
  const out = path.join(BACKUP_DIR, name);
  backupRunning = true;
  const child = spawn(tar, ['-czf', out, '-C', DATA_DIR].concat(parts), { windowsHide: true });
  let err = '';
  if (child.stderr) child.stderr.on('data', (b) => { err += String(b); });
  child.on('error', (e) => { backupRunning = false; log('⚠️ 备份失败：' + e.message); });
  child.on('close', (code) => {
    backupRunning = false;
    if (code === 0) {
      let size = 0;
      try { size = fs.statSync(out).size; } catch (_) {}
      log(`🗄️ 自动备份完成 ${name}（${(size / 1048576).toFixed(1)} MB，内容 ${parts.join(' / ')}）`);
      pruneBackups();
      invalidateStorageCache();
    } else {
      log(`⚠️ 备份失败（tar 退出码 ${code}）：${err.trim().slice(0, 200)}`);
      try { fs.unlinkSync(out); } catch (_) {}
    }
  });
  return true;
}

/* 每天 03:20 之后补做当日备份（开机晚了也会补），避开整点抓取 */
function maybeDailyBackup() {
  const now = new Date();
  if (now.getHours() < 3 || (now.getHours() === 3 && now.getMinutes() < 20)) return;
  startBackup(now);
}

/* ------------------------------------------------------------------ */
/* 每日自动导入历史分时（通达信 vipdoc .lc1 → data\minute）             */
/* 由设置页开关控制；每 15 分钟扫一次 vipdoc 末尾交易日，发现有更新的  */
/* 交易日才跑增量导入（已覆盖的股票只读 32B 尾巴直接跳过）。            */
/* ------------------------------------------------------------------ */
const MINUTE_AUTO_SCAN_MS = 15 * 60 * 1000;
let minuteAutoPending = null; // { latest } 自动任务进行中
let minuteAutoBusy = false;
let minuteAutoLastScanAt = 0;

function minuteAutoInfo() {
  return {
    enabled: cfg.minuteAuto === true,
    path: cfg.minutePath || '',
    lastDate: cfg.minuteAutoLastDate || '',
    lastAt: cfg.minuteAutoLastAt || 0,
    lastWritten: cfg.minuteAutoLastWritten || 0,
    lastUpToDate: cfg.minuteAutoLastUpToDate || 0,
    error: cfg.minuteAutoLastError || '',
  };
}

function recordMinuteAutoFinish(st) {
  if (!minuteAutoPending) return;
  const latest = minuteAutoPending.latest;
  minuteAutoPending = null;
  const s = st.summary || {};
  if (s.errors) {
    saveConfig({ minuteAutoLastError: `部分失败（${s.errors} 个错误）`, minuteAutoLastAt: Date.now() });
    return;
  }
  saveConfig({
    minuteAutoLastDate: latest,
    minuteAutoLastAt: Date.now(),
    minuteAutoLastWritten: s.written || 0,
    minuteAutoLastUpToDate: s.upToDate || 0,
    minuteAutoLastError: '',
  });
  log(`📥 自动导入完成：最新 ${latest} · 新增 ${s.written || 0} 日 · 无新数据 ${s.upToDate || 0} 只 · 耗时 ${s.elapsed}s`);
}

async function maybeMinuteAutoImport(now = new Date()) {
  if (cfg.minuteAuto !== true || !cfg.minutePath) return;
  if (minuteAutoBusy || minuteAutoPending || minuteImport.getStatus().running) return;
  const t = Date.now();
  if (minuteAutoLastScanAt && t - minuteAutoLastScanAt < MINUTE_AUTO_SCAN_MS) return;
  minuteAutoLastScanAt = t;
  minuteAutoBusy = true;
  try {
    let scanned;
    try {
      scanned = await minuteImport.scanLatestDateAsync(cfg.minutePath);
    } catch (e) {
      const msg = String((e && e.message) || e);
      if (msg !== cfg.minuteAutoLastError) {
        saveConfig({ minuteAutoLastError: msg });
        log('⚠️ 自动导入扫描失败：' + msg);
      }
      return;
    }
    // 扫描期间用户可能刚点了手动导入：让手动任务跑完，15 分钟后再看
    if (minuteImport.getStatus().running) return;
    const latest = scanned.latest;
    if (!latest) return;
    if (cfg.minuteAutoLastDate && latest <= cfg.minuteAutoLastDate) {
      if (cfg.minuteAutoLastError) saveConfig({ minuteAutoLastError: '' });
      return;
    }
    const todayKey = dateKey(now);
    const hhmm = now.getHours() * 100 + now.getMinutes();
    // 当天数据在 15:05 前不自动落盘，避免把盘中不完整的 .lc1 当收盘数据保存
    if (latest === todayKey && hhmm < 1505) return;
    minuteAutoPending = { latest };
    let st;
    try {
      st = minuteImport.startImport({
        path: scanned.vipdoc,
        skipCovered: true,
        outDir: MINUTE_DIR,
        archiveDir: MINUTE_ARCHIVE_DIR,
      });
    } catch (e) {
      minuteAutoPending = null;
      throw e;
    }
    log(`📥 自动导入历史分时：检测到最新 ${latest}，扫描 ${st.total} 只`);
  } catch (e) {
    minuteAutoPending = null;
    const msg = String((e && e.message) || e);
    if (msg !== cfg.minuteAutoLastError) {
      saveConfig({ minuteAutoLastError: msg });
      log('⚠️ 自动导入历史分时失败：' + msg);
    }
  } finally {
    minuteAutoBusy = false;
  }
}

async function tick() {
  // 每日备份：不依赖开机时间，03:20 之后任一次 tick 补做
  try { maybeDailyBackup(); } catch (e) { log('备份调度异常: ' + e.message); }
  // 每日自动导入历史分时：检测到 vipdoc 有新交易日才跑增量导入
  maybeMinuteAutoImport().catch((e) => log('自动导入调度异常: ' + e.message));
  // 每日健康巡检：15:10 后把当天数据体检结果落盘（设置页数据健康区块据此标红）
  try { maybeDailyHealthLog(); } catch (e) { log('每日健康巡检异常: ' + e.message); }
  // 历史分时自动归档：交易日收盘后检查（maybeAutoArchiveMinutes 内部 6 小时节流，不会每次 tick 都扫目录）
  try {
    const _n = new Date();
    if (_n.getDay() >= 1 && _n.getDay() <= 5 && _n.getHours() >= 15) maybeAutoArchiveMinutes();
  } catch (e) { log('自动归档调度异常: ' + e.message); }
  // 连板收盘快照：独立于热榜调度，每个交易日 15:05~15:59 窗口落盘一次
  maybeCaptureLimitClose().catch((e) => log('连板收盘调度异常: ' + e.message));
  // 收盘自动复盘：交易日 15:30 后把热榜 + 情绪 + 预案归档到原子笔记
  maybeAutoReviewClose().catch((e) => log('收盘自动复盘调度异常: ' + e.message));

  if (!cfg.apiKey || capturing || cfg.autoCapture === false) return;

  const now = new Date();
  const hk = hourKey(now);
  if (recordedHours.has(hk)) return;

  const tried = attempts.get(hk) || 0;
  if (tried >= 3) return;
  // 指数退避：第 2 次尝试等 3 分钟，第 3 次等 10 分钟
  const backoffMin = [3, 10, 10][Math.min(tried, 2)];
  if (Date.now() - lastAttemptAt < backoffMin * 60 * 1000) return;

  // 优先整点 00 分直接抓（首试不打抖动，落档尽量贴 00 分）；失败重试时加 0~100 秒随机抖动错峰
  if (tried > 0 && (now.getMinutes() * 60 + now.getSeconds()) < jitterSec(hk, tried)) return;

  // 超出整点窗口 = 补抓（例如开机时已过整点）。自动补抓默认关闭，需用户开启。
  // 同一整点槽内的重试（tried>0）不受窗口限制，否则退避拉长后会被窗口卡死。
  const onTime = now.getMinutes() < ONTIME_WINDOW_MIN || tried > 0;
  if (!onTime && !cfg.autoCatchUp) return;

  log(onTime
    ? `⏰ 整点抓取（${hk}）第 ${tried + 1} 次尝试`
    : `🩹 自动补抓（${hk}）第 ${tried + 1} 次尝试`);
  await runCapture(onTime ? (tried === 0 ? 'hourly' : 'retry') : 'catchup');
  nextCaptureAt = computeNextCaptureAt();
}

function startScheduler() {
  refreshRecordIndex();
  loadLatestLimit();
  log(`服务启动：已有 ${recordIds.size} 条记录，已覆盖 ${recordedHours.size} 个整点`);
  if (latestLimit) {
    const m = latestLimit.sentiment || {};
    log(`连板情绪：最近快照 ${latestLimit.id}（涨停 ${m.limitUp || 0} · 最高 ${m.maxStreak || 0} 板 · 情绪 ${m.score || 0}）`);
  }
  if (process.env.FUYAO_NO_SCHED) {
    log('调度已禁用（FUYAO_NO_SCHED=1）：仅提供页面与接口');
    return;
  }
  tick().catch((e) => log('调度异常: ' + e.message));
  setInterval(() => {
    tick().catch((e) => log('调度异常: ' + e.message));
  }, 30 * 1000).unref();
  // 每小时刷新一次索引，防止外部文件变动
  setInterval(() => refreshRecordIndex(), 10 * 60 * 1000).unref();
}

/* ------------------------------------------------------------------ */
/* 导出                                                               */
/* ------------------------------------------------------------------ */

/* 涨停原因（概念）缓存：同一交易日 30 分钟内复用，导出多工作表时同一日期只抓一次 */
const reasonCache = new Map(); // ymd(YYYYMMDD) -> { at, map }
async function reasonsForDate(ymdStr) {
  const now = Date.now();
  const hit = reasonCache.get(ymdStr);
  if (hit && now - hit.at < 30 * 60 * 1000) return hit.map;
  try {
    const map = await limitPool.fetchThsReasons(ymdStr);
    reasonCache.set(ymdStr, { at: now, map });
    return map;
  } catch (e) {
    log(`  涨停原因取用失败（${ymdStr}）：${e.message}`);
    reasonCache.set(ymdStr, { at: now, map: new Map() });
    return new Map();
  }
}

function recordToSheet(rec, reasonMap) {
  const rows = [SHEET_HEADER.slice()];
  for (const s of rec.rows || []) {
    const hit = reasonMap && s.ticker ? reasonMap.get(String(s.ticker)) : null;
    rows.push([
      s.rank ?? '',
      s.emRank != null && Number.isFinite(Number(s.emRank)) ? Number(s.emRank) : '',
      s.ticker || '',
      s.name || '',
      s.price != null && Number.isFinite(s.price) ? Number(s.price) : '',
      s.changePct != null && Number.isFinite(s.changePct) ? Number(s.changePct) : '',
      s.heat != null && Number.isFinite(s.heat) ? Number(s.heat) : '',
      hit && hit.reason ? hit.reason : '',
      s.exchange || '',
      rec.capturedAt || '',
    ]);
  }
  return { name: rec.sheetName || rec.id, rows, widths: SHEET_WIDTHS };
}

async function buildExport(records, title) {
  const sheets = [];
  /* 先把涉及到的交易日涨停原因抓好（按日期缓存），再逐表填充概念列 */
  const days = Array.from(new Set(records
    .map((rec) => String(rec.capturedAt || rec.id || '').slice(0, 10))
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))));
  const reasonMaps = new Map();
  await Promise.all(days.map(async (d) => {
    reasonMaps.set(d, await reasonsForDate(d.replace(/-/g, '')));
  }));

  const indexRows = [['工作表', '抓取时间', '股票数']];
  for (const rec of records) {
    indexRows.push([rec.sheetName || rec.id, rec.capturedAt || '', rec.count ?? (rec.rows || []).length]);
  }
  sheets.push({ name: '索引', rows: indexRows, widths: [22, 20, 8] });
  for (const rec of records) {
    const day = String(rec.capturedAt || rec.id || '').slice(0, 10);
    sheets.push(recordToSheet(rec, reasonMaps.get(day)));
  }
  return buildWorkbook(sheets);
}

function loadRecords({ days, from, to, limit } = {}) {
  let ids = listRecordIds();
  if (from) ids = ids.filter((id) => id.slice(0, 10) >= from);
  if (to) ids = ids.filter((id) => id.slice(0, 10) <= to);
  if (days && Number(days) > 0) {
    const since = new Date(Date.now() - Number(days) * 86400000);
    const sinceKey = dateKey(since);
    ids = ids.filter((id) => id.slice(0, 10) >= sinceKey);
  }
  if (limit && Number(limit) > 0) ids = ids.slice(-Number(limit));
  const out = [];
  for (const id of ids) {
    const rec = readRecord(id);
    if (rec) out.push(rec);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* HTTP                                                               */
/* ------------------------------------------------------------------ */

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.apk': 'application/vnd.android.package-archive',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

function sendJson(res, code, data) {
  const body = Buffer.from(JSON.stringify(data), 'utf8');
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

/* 较大的 JSON（如全区间名次数据）在客户端支持时 gzip 传输，首屏体积可降到约 1/5 */
function sendJsonMaybeGzip(req, res, code, data, minBytes = 16384) {
  const raw = Buffer.from(JSON.stringify(data), 'utf8');
  const ae = String((req && req.headers && req.headers['accept-encoding']) || '');
  if (raw.length >= minBytes && /\bgzip\b/.test(ae)) {
    try {
      const gz = zlib.gzipSync(raw, { level: 4 });
      res.writeHead(code, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Encoding': 'gzip',
        'Content-Length': gz.length,
        'Cache-Control': 'no-store',
        'Vary': 'Accept-Encoding',
      });
      return res.end(gz);
    } catch (_) {}
  }
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': raw.length,
    'Cache-Control': 'no-store',
  });
  res.end(raw);
}

function sendText(res, code, text, type = 'text/plain; charset=utf-8') {
  const body = Buffer.from(text, 'utf8');
  res.writeHead(code, { 'Content-Type': type, 'Content-Length': body.length });
  res.end(body);
}

function readBody(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('请求体过大'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('请求体不是合法 JSON'));
      }
    });
    req.on('error', reject);
  });
}

function sameOriginOk(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  // 微信 / 豆包 / 各家 WebView 里，页面常处在沙箱或代理环境，Origin 就是字符串 "null"。
  // 以前 new URL('null') 直接抛异常 → 返回 false → 所有写接口（删除、抓取、设置）一律 403，
  // 表现就是「手机上点删除没反应 / 提示非法来源」。这种场景必须放行。
  if (origin === 'null') return true;
  try {
    const u = new URL(origin);
    // 与当前访问地址完全同源即放行（手机通过局域网 IP 访问时 Origin 也是这个 IP）
    if (req.headers.host && u.host === req.headers.host) return true;
    if (u.hostname === '127.0.0.1' || u.hostname === 'localhost') return true;
    // 内网穿透 / 反向代理会把 Host 改写掉，同源判断失效。
    // 用浏览器给的 Sec-Fetch-Site 兜底：same-origin / same-site / none（直接输入网址）都算自己人，
    // 只有真正的 cross-site（别的网站偷偷发请求）才拦。
    const site = String(req.headers['sec-fetch-site'] || '').toLowerCase();
    if (site === 'same-origin' || site === 'same-site' || site === 'none') return true;
    return false;
  } catch {
    return false;
  }
}

/* ---- 静态资源：ETag + gzip 缓存 ----
   原来 HTML 是 no-store（禁掉浏览器缓存也禁掉 bfcache），每切一次页就重下 200KB+。
   现在改成 no-cache + ETag：内容没改就 304（几十字节），改了立刻生效；同时开 gzip，首屏传输量降到 1/4。 */
const zlib = require('node:zlib');
const gzCache = new Map(); // fullPath -> { key, buf }

/* 静态资源版本戳：常驻 iframe 靠它发现磁盘上的 HTML/CSS/JS 已更新。
   只统计会进页面的顶层文件与 pages/ 构建产物，800ms 内复用同一次统计。 */
let _uiStampCache = { at: 0, val: '' };
function uiStamp() {
  const now = Date.now();
  if (_uiStampCache.val && now - _uiStampCache.at < 800) return _uiStampCache.val;
  let maxMtime = 0, totalSize = 0, files = 0;
  const addFile = (full) => {
    try {
      const st = fs.statSync(full);
      if (!st.isFile()) return;
      if (st.mtimeMs > maxMtime) maxMtime = st.mtimeMs;
      totalSize += st.size;
      files += 1;
    } catch (_) {}
  };
  try {
    for (const name of fs.readdirSync(PUBLIC_DIR)) {
      if (/\.(html|js|css|webmanifest)$/i.test(name)) addFile(path.join(PUBLIC_DIR, name));
    }
    const pagesDir = path.join(PUBLIC_DIR, 'pages');
    try {
      for (const name of fs.readdirSync(pagesDir)) {
        if (/\.js$/i.test(name)) addFile(path.join(pagesDir, name));
      }
    } catch (_) {}
  } catch (_) {}
  const val = Math.floor(maxMtime).toString(36) + '-' + totalSize.toString(36) + '-' + files.toString(36);
  _uiStampCache = { at: now, val };
  return val;
}

function gzipFor(full, data, mtimeMs) {
  const key = `${mtimeMs}:${data.length}`;
  const hit = gzCache.get(full);
  if (hit && hit.key === key) return hit.buf;
  let buf = null;
  try { buf = zlib.gzipSync(data, { level: 6 }); } catch (_) { buf = null; }
  if (gzCache.size > 80) gzCache.clear();
  gzCache.set(full, { key, buf });
  return buf;
}

function serveStatic(req, res, urlPath) {
  let rel = urlPath === '/' ? 'dashboard.html' : urlPath.replace(/^\/+/, '');
  if (rel === 'trend' || rel === 'trend/') rel = 'trend.html';
  if (rel === 'limit' || rel === 'limit/') rel = 'limit.html';
  if (rel === 'freq' || rel === 'freq/') rel = 'freq.html';
  if (rel === 'notes' || rel === 'notes/') rel = 'notes.html';
  if (rel === 'lianban' || rel === 'lianban/') rel = 'lianban.html';
  if (rel === 'history' || rel === 'history/') rel = 'history.html';
  if (rel === 'dashboard' || rel === 'dashboard/') rel = 'dashboard.html';
  if (rel === 'manual' || rel === 'manual/') rel = 'manual.html';
  const full = path.join(PUBLIC_DIR, rel);
  if (!full.startsWith(PUBLIC_DIR)) return sendText(res, 403, 'Forbidden');
  fs.stat(full, (stErr, st) => {
    if (stErr || !st.isFile()) {
      return sendText(res, 404, 'Not found: ' + urlPath + '\n入口：/ （数据总览） · /history.html （历史热榜）');
    }
    const ext = path.extname(full).toLowerCase();
    const etag = 'W/"' + st.size.toString(16) + '-' + Math.floor(st.mtimeMs).toString(16) + '"';
    if (req.headers['if-none-match'] === etag) {
      res.writeHead(304, { ETag: etag, 'Cache-Control': 'no-cache' });
      return res.end();
    }
    fs.readFile(full, (err, raw) => {
      if (err) return sendText(res, 404, 'Not found: ' + urlPath);
      const compressible = /\.(html|js|css|json|svg|md|txt)$/.test(ext);
      const wantsGzip = compressible && /\bgzip\b/.test(String(req.headers['accept-encoding'] || ''));
      let body = raw;
      const headers = {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        ETag: etag,
        Vary: 'Accept-Encoding',
        // HTML 走协商缓存：没变就 304，变了立刻拿到新版；也不再挡 bfcache（返回上一页是瞬间的）
        'Cache-Control': ext === '.html' ? 'no-cache' : (full.includes('vendor') ? 'public, max-age=2592000' : 'no-cache'),
      };
      if (wantsGzip) {
        const gz = gzipFor(full, raw, st.mtimeMs);
        if (gz) { body = gz; headers['Content-Encoding'] = 'gzip'; }
      }
      headers['Content-Length'] = body.length;
      res.writeHead(200, headers);
      res.end(body);
    });
  });
}

function xlsxHeaders(records, filenameBase) {
  const span = records.length
    ? `${records[0].id.slice(0, 10)}_${records[records.length - 1].id.slice(0, 10)}`
    : dateKey(new Date());
  return { span, filenameBase };
}

// 枚举本机已安装字体（Windows 注册表 + 字体目录），供外观设置读取设备全部字体
function listSystemFonts() {
  const names = new Set();
  // 1) 注册表（最全，含粗体/斜体变体）
  for (const hive of [
    'HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Fonts',
    'HKCU\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Fonts'
  ]) {
    try {
      const out = execFileSync('reg', ['query', hive], { encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'] });
      out.split('\n').forEach((line) => {
        const m = line.match(/^\s*(.+?)\s+REG_SZ\s+/);
        if (!m) return;
        let n = m[1].trim().replace(/\s*\((?:TrueType|OpenType|All res|Device|True Type)[^)]*\)\s*$/i, '').trim();
        // 去掉 -Regular/-Bold/-Italic 等变体后缀（含驼峰连写），归并到 family
        n = n.replace(/[-_ ]?(Regular|BoldItalic|ItalicBold|Bold|Italic|Light|Medium|Semibold|Heavy|Black|Thin|Condensed|Demibold|ExtraBold|Book|Oblique|Standard|Narrow)[-_ ]?(?:Italic|Condensed)?$/i, '').trim();
        n = n.replace(/[-_ ]?(Regular|Bold|Italic|Light|Medium|BoldItalic)$/i, '').trim();
        // 清洗复合名/尺寸参数/可变字体后缀，避免显示成"乱码"般的怪名字
        n = n.split(/\s*&\s*/)[0];                       // "Cambria & Cambria Math" → Cambria
        n = n.replace(/[-_]?VariableFont.*$/i, ''); // BodoniModa-...-VariableFont_opsz,wght / ..._VariableFont_wght
        n = n.replace(/[-_](?:Italic|Regular|Bold)$/i, '');
        n = n.replace(/\s*\([^)]*\)\s*$/, '');           // 尾部 "(120)" 之类括号
        n = n.replace(/[\s,]+(?:\d+[\s,]*)+$/, '');      // "Courier 10,12,15" → Courier
        n = n.replace(/[-_]\d+$/, '');                    // 尾部 "-120" 之类
        n = n.trim();
        if (n && !/^[\d.]+$/.test(n)) names.add(n);
      });
    } catch (e) { /* 忽略单个 hive 失败 */ }
  }
  // 2) 字体目录兜底（中文系统字体名常与文件名不同，补充文件名去扩展）
  for (const dir of [path.join(process.env.WINDIR || 'C:\\Windows', 'Fonts')]) {
    try {
      fs.readdirSync(dir).forEach((f) => {
        if (/\.(ttf|otf|ttc)$/i.test(f)) {
          let n = f.replace(/\.(ttf|otf|ttc)$/i, '');
          n = n.replace(/[-_]?VariableFont.*$/i, ''); // 去掉 VariableFont_opsz,wght / _VariableFont_wght
          n = n.replace(/[-_](?:Italic|Regular|Bold)$/i, '');
          n = n.replace(/[-_](?:Regular|Bold|Italic|BoldItalic|Light|Medium|Semibold)$/i, '');
          n = n.replace(/[\s,]+(?:\d+[\s,]*)+$/, '').trim();
          if (n && !/^[\d.]+$/.test(n)) names.add(n);
        }
      });
    } catch (e) { /* 忽略 */ }
  }
  const arr = Array.from(names).sort((a, b) => a.localeCompare(b, 'zh-CN'));
  return arr;
}
let _fontsCache = null;
let _fontsCacheAt = 0;

/* ------------------------------------------------------------------ */
/* 运营中心：数据体检缓存 / 存储看板 / 备份恢复 / 每日健康巡检 / 复盘图 */
/* ------------------------------------------------------------------ */

const MINUTE_DIR = path.join(DATA_DIR, 'minute');
const MINUTE_ARCHIVE_DIR = path.join(DATA_DIR, 'minute-archive');
const HEALTH_LOG_DIR = path.join(DATA_DIR, 'health-log');

/* ---- 数据体检（/api/data-health）：按目录签名缓存 60s，避免每次全量读 1300+ 文件 ---- */
const DATA_HEALTH_TTL = 60 * 1000;
let dataHealthCache = null; // { sig, at, payload }

function isPreopenHourId(id) {
  /* 09:00 盘前集合竞价档：同花顺涨停池此时常为空（抓取侧已按预期跳过），单独归类不报 warn */
  return /_09-00$/.test(String(id || ''));
}

function computeDataHealth(force) {
  const ids = listRecordIds();
  const hourlyIds = listHourlyLimitIds();
  const sig = [ids.length, ids[0] || '', ids[ids.length - 1] || '', hourlyIds.length, hourlyIds[hourlyIds.length - 1] || ''].join('|');
  if (!force && dataHealthCache && dataHealthCache.sig === sig && Date.now() - dataHealthCache.at < DATA_HEALTH_TTL) {
    return Object.assign({}, dataHealthCache.payload, { cached: true, elapsedMs: 0 });
  }
  const started = Date.now();
  const hourlySet = new Set(hourlyIds);
  const hourlySince = hourlyIds[0] || null;
  const sinceIds = hourlySince ? ids.filter((id) => id >= hourlySince) : [];
  const missingHourly = sinceIds.filter((id) => !hourlySet.has(id));
  const missingPreopen = missingHourly.filter(isPreopenHourId);
  const missingSignificant = missingHourly.filter((id) => !isPreopenHourId(id));
  let badRecords = 0;
  for (const id of ids) {
    const fp = recordFilePath(id);
    try {
      const rec = JSON.parse(fs.readFileSync(fp, 'utf8'));
      if (!rec || !Array.isArray(rec.rows)) badRecords += 1;
    } catch (_) { badRecords += 1; }
  }
  let badHourly = 0;
  let hourlyStocks = 0;
  for (const id of hourlyIds) {
    try {
      const snap = JSON.parse(zlib.gunzipSync(fs.readFileSync(hourlyLimitPath(id))).toString('utf8'));
      if (!snap || !Array.isArray(snap.limitUp)) badHourly += 1;
      else hourlyStocks += snap.limitUp.length;
    } catch (_) { badHourly += 1; }
  }
  const latestId = ids[ids.length - 1] || null;
  const latestRec = latestId ? readRecord(latestId) : null;
  const cov7 = computeCoverage(7);
  let realDataDir = DATA_DIR;
  try { realDataDir = fs.realpathSync(DATA_DIR); } catch (_) {}
  const warn = badRecords > 0 || badHourly > 0 || missingSignificant.length > 0;
  const payload = {
    ok: true,
    status: warn ? 'warn' : 'ok',
    dataDir: DATA_DIR,
    realDataDir,
    recordCount: ids.length,
    latestId,
    latestAt: (latestRec && latestRec.capturedAt) || latestId,
    latestCount: latestRec ? (latestRec.count == null ? (latestRec.rows || []).length : latestRec.count) : 0,
    hourlyCount: hourlyIds.length,
    hourlySince,
    hourlyLatest: hourlyIds[hourlyIds.length - 1] || null,
    hourlyExpected: sinceIds.length,
    hourlyCovered: sinceIds.length - missingHourly.length,
    hourlyMissing: missingHourly.length,
    hourlyMissingSample: missingHourly.slice(0, 10),
    hourlyMissingPreopen: missingPreopen.length,
    hourlyMissingPreopenSample: missingPreopen.slice(0, 10),
    hourlyMissingSignificant: missingSignificant.length,
    hourlyMissingSignificantSample: missingSignificant.slice(0, 10),
    hourlyStocks,
    badRecords,
    badHourly,
    backup: backupStatus(),
    coverage7d: { total: cov7.total, covered: cov7.covered, missingCount: cov7.missingCount, coverage: cov7.coverage },
    capturing,
    lastCaptureAt: lastCaptureAt || null,
    lastError: lastError || null,
    consecutiveFailures,
    nextCaptureLocal: `${dateKey(nextCaptureAt)} ${timeStr(nextCaptureAt)}`,
    elapsedMs: Date.now() - started,
    checkedAt: nowIso(),
    cached: false,
  };
  dataHealthCache = { sig, at: Date.now(), payload };
  return payload;
}

/* ---- 存储看板：各目录大小/文件数/日期范围 + 磁盘余量 ----
   生产环境 minute 目录有 36 万个小文件，逐文件 stat 约 30 秒，不能在 HTTP 请求里同步扫：
   先用 data/storage-cache.json（内存）快照立即返回，过期或点刷新时后台重算，
   返回 refreshing=true 由前端轮询拿新快照。 */
const STORAGE_TTL = 10 * 60 * 1000;
let storageCache = null; // { at, data }
let storageInflight = null;
let storageRefreshing = false;
const STORAGE_CACHE_FILE = path.join(DATA_DIR, 'storage-cache.json');
function invalidateStorageCache() {
  storageCache = null;
  try { fs.unlinkSync(STORAGE_CACHE_FILE); } catch (_) {}
}
function loadStorageCacheFromDisk() {
  if (storageCache) return storageCache;
  try {
    const j = JSON.parse(fs.readFileSync(STORAGE_CACHE_FILE, 'utf8'));
    if (j && j.at && j.data && j.data.ok) { storageCache = { at: j.at, data: j.data }; return storageCache; }
  } catch (_) {}
  return null;
}
function saveStorageCacheToDisk() {
  if (!storageCache) return;
  try {
    const tmp = STORAGE_CACHE_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify({ at: storageCache.at, data: storageCache.data }));
    fs.renameSync(tmp, STORAGE_CACHE_FILE);
  } catch (_) {}
}

function dateFromFileName(name) {
  const m = /(\d{4})-?(\d{2})-?(\d{2})/.exec(String(name || '')) || /^(\d{4})(\d{2})\./.exec(String(name || ''));
  if (!m) return '';
  return `${m[1]}-${m[2]}-${m[3] || '01'}`;
}

async function statDirTree(root, withDates) {
  const out = { files: 0, bytes: 0, minDate: '', maxDate: '' };
  const stack = [root];
  while (stack.length) {
    const dir = stack.pop();
    let ents;
    try { ents = await fs.promises.readdir(dir, { withFileTypes: true }); } catch (_) { continue; }
    for (const e of ents) {
      const fp = path.join(dir, e.name);
      if (e.isDirectory()) { stack.push(fp); continue; }
      if (!e.isFile()) continue;
      let st;
      try { st = await fs.promises.stat(fp); } catch (_) { continue; }
      out.files += 1;
      out.bytes += st.size;
      if (withDates) {
        const d = dateFromFileName(e.name);
        if (d) {
          if (!out.minDate || d < out.minDate) out.minDate = d;
          if (!out.maxDate || d > out.maxDate) out.maxDate = d;
        }
      }
      if ((out.files & 511) === 0) await new Promise((r) => setImmediate(r));
    }
  }
  return out;
}

const STORAGE_DIR_DEFS = [
  ['records', '热榜记录', true],
  ['limit', '连板快照（收盘）', true],
  ['limit-hourly', '连板时点快照', true],
  ['limit-fallback', '连板兜底数据', false],
  ['concepts', '概念缓存', false],
  ['minute-archive', '历史分时归档（按月）', true],
  ['backups', '每日备份', true],
  ['auto-review', '自动收盘复盘', true],
];

function storageDiskInfo() {
  try {
    const sf = fs.statfsSync(DATA_DIR);
    const total = Number(sf.blocks) * Number(sf.bsize);
    const free = Number(sf.bfree) * Number(sf.bsize);
    const avail = Number(sf.bavail) * Number(sf.bsize);
    return {
      totalBytes: total, freeBytes: free, availBytes: avail,
      freeGB: Math.round(avail / 1073741824 * 10) / 10,
      totalGB: Math.round(total / 1073741824 * 10) / 10,
      usedPct: total > 0 ? Math.round((1 - free / total) * 1000) / 10 : null,
    };
  } catch (_) { return null; }
}

function storageBackupQuick() {
  const bkNames = listBackups();
  let bkTotal = 0;
  const bkList = [];
  for (const n of bkNames) {
    try {
      const st = fs.statSync(path.join(BACKUP_DIR, n));
      bkTotal += st.size;
      bkList.push({ name: n, bytes: st.size, mtime: st.mtimeMs });
    } catch (_) {}
  }
  return {
    count: bkNames.length, keep: backupKeepDays(), totalBytes: bkTotal,
    last: bkNames[bkNames.length - 1] || null,
    list: bkList.slice(-30).reverse(),
    running: backupRunning,
    restoreRunning: !!(typeof restoreState !== 'undefined' && restoreState && restoreState.running),
  };
}

async function computeStorageFull() {
  const started = Date.now();
  const keepDays = minuteKeepDays();
  const dirs = [];
  let plan = null;
  let planErr = '';
  try {
    plan = await minuteArchive.planArchive({ minuteDir: MINUTE_DIR, keepDays });
    const ymd = (s) => (s ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : '');
    dirs.push({
      key: 'minute', label: '历史分时（1 分钟明细）',
      files: plan.totalFiles, bytes: plan.totalBytes,
      minDate: ymd(plan.minDate), maxDate: ymd(plan.maxDate),
    });
  } catch (e) {
    planErr = String((e && e.message) || e);
    dirs.push({ key: 'minute', label: '历史分时（1 分钟明细）', files: 0, bytes: 0, minDate: '', maxDate: '', error: planErr });
  }
  for (const [key, label, withDates] of STORAGE_DIR_DEFS) {
    const s = await statDirTree(path.join(DATA_DIR, key), withDates);
    dirs.push(Object.assign({ key, label }, s));
  }
  let totalBytes = 0, totalFiles = 0;
  for (const d of dirs) { totalBytes += d.bytes || 0; totalFiles += d.files || 0; }
  const backup = storageBackupQuick();
  const disk = storageDiskInfo();
  const ma = minuteArchive.getStatus();
  return {
    ok: true,
    at: Date.now(),
    elapsedMs: Date.now() - started,
    dataDir: DATA_DIR,
    dirs, totalBytes, totalFiles,
    disk,
    policy: { minuteKeepDays: keepDays, minuteArchiveAuto: cfg.minuteArchiveAuto !== false },
    minuteArchive: {
      running: !!ma.running,
      plan: plan ? {
        keepDays, totalDates: plan.totalDates, cutoffDate: plan.cutoffDate,
        oldDates: plan.oldDates, oldFiles: plan.oldFiles, oldBytes: plan.oldBytes,
        codes: plan.codes, archiveFiles: plan.archiveFiles,
      } : null,
      planError: planErr || '',
      summary: ma.summary || null,
    },
    backup,
    cached: false,
  };
}

function refreshStorage() {
  if (storageInflight) return storageInflight;
  storageRefreshing = true;
  storageInflight = (async () => {
    try {
      const data = await computeStorageFull();
      storageCache = { at: Date.now(), data };
      saveStorageCacheToDisk();
      return data;
    } finally {
      storageRefreshing = false;
      storageInflight = null;
    }
  })();
  return storageInflight;
}

function storageSkeleton() {
  const keepDays = minuteKeepDays();
  const ma = minuteArchive.getStatus();
  return {
    ok: true, at: 0, elapsedMs: 0, dataDir: DATA_DIR,
    dirs: [], totalBytes: 0, totalFiles: 0,
    disk: storageDiskInfo(),
    policy: { minuteKeepDays: keepDays, minuteArchiveAuto: cfg.minuteArchiveAuto !== false },
    minuteArchive: { running: !!ma.running, plan: null, planError: '', summary: ma.summary || null },
    backup: storageBackupQuick(),
    cached: false,
  };
}

async function getStorageSnapshot(force) {
  const c = loadStorageCacheFromDisk();
  const now = Date.now();
  const age = c ? (now - c.at) : Infinity;
  if (force || age > STORAGE_TTL) {
    refreshStorage().catch((e) => log('存储统计失败：' + ((e && e.message) || e)));
  }
  if (c) {
    return Object.assign({}, c.data, {
      cached: true,
      stale: age > STORAGE_TTL,
      ageMs: age,
      computing: false,
      refreshing: storageRefreshing || !!storageInflight,
    });
  }
  const sk = storageSkeleton();
  sk.computing = true;
  sk.stale = true;
  sk.ageMs = 0;
  sk.refreshing = storageRefreshing || !!storageInflight;
  return sk;
}

/* ---- 备份一键恢复：先 dry-run 预览，再恢复前自动快照 → 解包校验 → 合并覆盖 ---- */
const restoreState = { running: false, startedAt: 0, name: '', phase: '' };
const OPS_TMP_DIR = path.join(DATA_DIR, '.tmp');

function opsTmpDir(prefix) {
  // 不用 os.tmpdir()：本机 Node 进程对系统 Temp 目录无写权限（EPERM），统一放 data\.tmp 下
  const dir = path.join(OPS_TMP_DIR, `${prefix}-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function tarExePath() {
  return path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
}

function runTar(args, timeoutMs) {
  return new Promise((resolve) => {
    execFile(tarExePath(), args, { windowsHide: true, maxBuffer: 16 * 1024 * 1024, timeout: timeoutMs || 120000 }, (err, stdout, stderr) => {
      resolve({
        code: err ? (typeof err.code === 'number' ? err.code : 1) : 0,
        stdout: String(stdout || ''),
        stderr: String(stderr || ''),
        error: err ? String(err.message || err) : '',
      });
    });
  });
}

function validRestoreName(name) {
  const n = String(name || '');
  if (!/^fuyao-(?:\d{4}-\d{2}-\d{2}|prerestore-\d{8}-\d{6})\.tar\.gz$/.test(n)) return false;
  return fs.existsSync(path.join(BACKUP_DIR, n));
}

function idSetInDir(dir, re, stripRe) {
  const out = new Set();
  let names = [];
  try { names = fs.readdirSync(dir); } catch (_) { return out; }
  for (const n of names) {
    if (re.test(n)) out.add(stripRe ? n.replace(stripRe, '') : n);
  }
  return out;
}

function removeDirSafe(dir) {
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) {}
}

function mergeCopyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  let n = 0;
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name);
    const d = path.join(dst, e.name);
    if (e.isDirectory()) n += mergeCopyDir(s, d);
    else if (e.isFile()) { fs.copyFileSync(s, d); n += 1; }
  }
  return n;
}

function createSafetySnapshot() {
  return new Promise((resolve) => {
    if (process.platform !== 'win32' || !fs.existsSync(tarExePath())) {
      resolve({ ok: false, error: '当前系统没有 tar.exe，无法创建恢复前快照' });
      return;
    }
    const parts = BACKUP_PARTS.filter((p) => fs.existsSync(path.join(DATA_DIR, p)));
    if (!parts.length) { resolve({ ok: false, error: '没有可备份的数据' }); return; }
    try { fs.mkdirSync(BACKUP_DIR, { recursive: true }); } catch (_) {}
    const d = new Date();
    const ts = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
    const name = `fuyao-prerestore-${ts}.tar.gz`;
    const out = path.join(BACKUP_DIR, name);
    const child = spawn(tarExePath(), ['-czf', out, '-C', DATA_DIR].concat(parts), { windowsHide: true });
    let err = '';
    if (child.stderr) child.stderr.on('data', (b) => { err += String(b); });
    child.on('error', (e) => resolve({ ok: false, error: e.message }));
    child.on('close', (code) => {
      if (code === 0) {
        let bytes = 0;
        try { bytes = fs.statSync(out).size; } catch (_) {}
        resolve({ ok: true, name, bytes });
      } else {
        try { fs.unlinkSync(out); } catch (_) {}
        resolve({ ok: false, error: (err || ('tar ' + code)).trim().slice(0, 200) });
      }
    });
  });
}

function diffSets(backupSet, curSet) {
  let added = 0, overwrite = 0, currentOnly = 0;
  for (const x of backupSet) { if (curSet.has(x)) overwrite += 1; else added += 1; }
  for (const x of curSet) { if (!backupSet.has(x)) currentOnly += 1; }
  return { added, overwrite, currentOnly };
}

async function restorePreview(name) {
  if (!validRestoreName(name)) return { ok: false, error: '备份文件不存在或名称不合法' };
  const bk = path.join(BACKUP_DIR, name);
  let bkBytes = 0;
  try { bkBytes = fs.statSync(bk).size; } catch (_) {}
  const tmp = opsTmpDir('restore-prev');
  try {
    const r = await runTar(['-xzf', bk, '-C', tmp], 120000);
    if (r.code !== 0) return { ok: false, error: '解包失败：' + (r.stderr || r.error || ('tar ' + r.code)).slice(0, 200) };
    const parts = BACKUP_PARTS.filter((p) => fs.existsSync(path.join(tmp, p)));
    const bRecords = idSetInDir(path.join(tmp, 'records'), /^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}\.json$/, /\.json$/);
    const bLimit = idSetInDir(path.join(tmp, 'limit'), /^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}\.json$/, /\.json$/);
    const bHourly = idSetInDir(path.join(tmp, 'limit-hourly'), /^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}\.json\.gz$/, /\.json\.gz$/);
    const cRecords = new Set(listRecordIds());
    const cLimit = new Set(listLimitIds());
    const cHourly = new Set(listHourlyLimitIds());
    let concepts = 0;
    try { concepts = (fs.readdirSync(path.join(tmp, 'concepts')) || []).length; } catch (_) {}
    let config = null;
    try {
      const c = JSON.parse(fs.readFileSync(path.join(tmp, 'config.json'), 'utf8'));
      config = { hasApiKey: !!c.apiKey, keyHint: keyHint(c.apiKey || '') };
    } catch (_) {}
    const lastOf = (set) => { const a = Array.from(set).sort(); return a[a.length - 1] || ''; };
    return {
      ok: true, dryRun: true, name,
      backupMB: Math.round(bkBytes / 10485.76) / 100,
      backupDate: (name.match(/\d{4}-\d{2}-\d{2}/) || [''])[0],
      parts,
      counts: { records: bRecords.size, limit: bLimit.size, hourly: bHourly.size, concepts },
      diff: {
        records: Object.assign(diffSets(bRecords, cRecords), { backupLatest: lastOf(bRecords), currentLatest: lastOf(cRecords) }),
        limit: diffSets(bLimit, cLimit),
        hourly: diffSets(bHourly, cHourly),
      },
      config,
      note: '恢复采用「合并覆盖」：备份里有的文件覆盖现有同名文件，备份里没有的现有数据不会被删除；恢复前会自动打一份当前快照。',
    };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  } finally {
    removeDirSafe(tmp);
  }
}

async function restoreApply(name) {
  if (restoreState.running) return { ok: false, error: '已有一个恢复任务正在进行，请稍等' };
  if (backupRunning) return { ok: false, error: '备份正在进行，请稍后再恢复' };
  if (!validRestoreName(name)) return { ok: false, error: '备份文件不存在或名称不合法' };
  if (!fs.existsSync(tarExePath())) return { ok: false, error: '当前系统没有 tar.exe，无法恢复' };
  restoreState.running = true;
  restoreState.startedAt = Date.now();
  restoreState.name = name;
  restoreState.phase = 'safety';
  const started = Date.now();
  const tmp = opsTmpDir('restore');
  try {
    // 1) 恢复前先给当前数据打一份快照，万一恢复错了还能回滚
    const safety = await createSafetySnapshot();
    if (!safety.ok) return { ok: false, error: '恢复前快照失败，已中止：' + safety.error };
    // 2) 解包到临时目录
    restoreState.phase = 'extract';
    const r = await runTar(['-xzf', path.join(BACKUP_DIR, name), '-C', tmp], 180000);
    if (r.code !== 0) return { ok: false, error: '解包失败：' + (r.stderr || r.error || ('tar ' + r.code)).slice(0, 200), safetySnapshot: safety.name };
    const parts = BACKUP_PARTS.filter((p) => fs.existsSync(path.join(tmp, p)));
    if (!parts.length) return { ok: false, error: '备份包里没有可恢复的数据', safetySnapshot: safety.name };
    // 3) 合并覆盖写回 data 目录
    restoreState.phase = 'copy';
    let copiedFiles = 0;
    for (const part of parts) {
      const src = path.join(tmp, part);
      const dst = path.join(DATA_DIR, part);
      if (part === 'config.json') {
        try { JSON.parse(fs.readFileSync(src, 'utf8')); } catch (_) { continue; }
        fs.copyFileSync(src, dst);
        copiedFiles += 1;
        continue;
      }
      copiedFiles += mergeCopyDir(src, dst);
    }
    // 4) 刷新内存索引与缓存
    refreshRecordIndex();
    recordSummaryCache.clear();
    recordReadCache.clear();
    latestLimit = null;
    limitPreviewCache = null;
    try { loadLatestLimit(); } catch (_) {}
    invalidateStorageCache();
    dataHealthCache = null;
    log(`♻️ 从备份恢复完成：${name}（写入 ${copiedFiles} 个文件，恢复前快照 ${safety.name}）`);
    return {
      ok: true, name, copiedFiles, parts,
      safetySnapshot: safety.name,
      elapsedMs: Date.now() - started,
      configNote: parts.includes('config.json') ? 'config.json 已恢复，重启服务后生效' : '',
    };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e) };
  } finally {
    removeDirSafe(tmp);
    restoreState.running = false;
    restoreState.phase = '';
  }
}

/* ---- 每日健康巡检：交易日 15:10 后把当天体检结果落盘，设置页据此标红 ---- */
function healthLogFilePath(day) { return path.join(HEALTH_LOG_DIR, day + '.json'); }

function maybeDailyHealthLog() {
  const now = new Date();
  const hhmm = now.getHours() * 100 + now.getMinutes();
  if (hhmm < 1510) return;
  const day = dateKey(now);
  const fp = healthLogFilePath(day);
  if (fs.existsSync(fp)) return;
  const dh = computeDataHealth(true);
  const entry = {
    date: day,
    at: nowIso(),
    status: dh.status,
    records: dh.recordCount,
    badRecords: dh.badRecords,
    badHourly: dh.badHourly,
    hourlySnapshots: dh.hourlyCount,
    hourlyMissing: dh.hourlyMissing,
    hourlyMissingSignificant: dh.hourlyMissingSignificant,
    hourlyMissingPreopen: dh.hourlyMissingPreopen,
    hourlyMissingSample: dh.hourlyMissingSample,
    coverage7d: dh.coverage7d,
  };
  try {
    fs.mkdirSync(HEALTH_LOG_DIR, { recursive: true });
    fs.writeFileSync(fp, JSON.stringify(entry, null, 1), 'utf8');
  } catch (_) {}
  if (dh.status !== 'ok') {
    log(`⚠️ 每日健康巡检异常：坏记录 ${dh.badRecords} / 坏快照 ${dh.badHourly} / 非盘前缺档 ${dh.hourlyMissingSignificant}`);
  } else {
    log(`✅ 每日健康巡检正常：记录 ${dh.recordCount} 条，时点快照 ${dh.hourlyCount} 档，7 日覆盖 ${dh.coverage7d.coverage}%`);
  }
  invalidateStorageCache();
}

function readHealthLogs(limit) {
  let names = [];
  try { names = fs.readdirSync(HEALTH_LOG_DIR).filter((n) => /^\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort(); } catch (_) { return []; }
  const out = [];
  for (const n of names.slice(-Math.max(1, limit || 14))) {
    try { out.push(JSON.parse(fs.readFileSync(path.join(HEALTH_LOG_DIR, n), 'utf8'))); } catch (_) {}
  }
  return out;
}

function readCheckAllResult() {
  try { return JSON.parse(fs.readFileSync(path.join(HEALTH_LOG_DIR, 'check-all.json'), 'utf8')); } catch (_) { return null; }
}

/* ---- 历史分时自动归档（导入结束后按保留策略跑；也可在设置页手动触发） ---- */
let archiveLogTimer = null;
let lastAutoArchiveCheckAt = 0;
const AUTO_ARCHIVE_CHECK_GAP = 6 * 3600 * 1000; // 非强制触发最多 6 小时查一次，避免每分钟 tick 都去扫目录
function maybeAutoArchiveMinutes(opts) {
  const force = !!(opts && opts.force);
  if (!force && cfg.minuteArchiveAuto === false) return;
  if (minuteArchive.getStatus().running) return;
  const now = Date.now();
  if (!force && now - lastAutoArchiveCheckAt < AUTO_ARCHIVE_CHECK_GAP) return;
  lastAutoArchiveCheckAt = now;
  const keepDays = minuteKeepDays();
  try {
    minuteArchive.startArchive({ minuteDir: MINUTE_DIR, archiveDir: MINUTE_ARCHIVE_DIR, keepDays });
  } catch (e) {
    if (force) throw e;
    log('自动归档未启动：' + ((e && e.message) || e));
    return;
  }
  if (archiveLogTimer) clearInterval(archiveLogTimer);
  archiveLogTimer = setInterval(() => {
    const s = minuteArchive.getStatus();
    if (s.running) return;
    clearInterval(archiveLogTimer);
    archiveLogTimer = null;
    invalidateStorageCache();
    if (s.summary && (s.summary.filesArchived > 0 || s.summary.errors > 0)) {
      const sm = s.summary;
      log(`🗜️ 历史分时归档${force ? '' : '（自动）'}完成：${sm.filesArchived} 个日文件 → ${sm.archiveFiles} 个按月归档（${(sm.bytesBefore / 1048576).toFixed(1)}MB → ${(sm.bytesAfter / 1048576).toFixed(1)}MB，省 ${(sm.savedBytes / 1048576).toFixed(1)}MB），错误 ${sm.errors}，耗时 ${sm.elapsed}s`);
    }
  }, 500);
  if (archiveLogTimer.unref) archiveLogTimer.unref();
}

/* ---- 收盘复盘长图数据：连板情绪（收盘快照）+ 当日热榜 Top10 + 较前一日热榜变化 ---- */
function buildReviewPayload(wantDate) {
  const day = /^\d{4}-\d{2}-\d{2}$/.test(String(wantDate || '')) ? wantDate : '';
  let snap = null, snapId = '';
  const lids = listLimitIds();
  if (day) {
    for (let i = lids.length - 1; i >= 0; i--) {
      if (lids[i].slice(0, 10) === day) { snapId = lids[i]; break; }
    }
    if (snapId) snap = readLimit(snapId);
  } else {
    if (!latestLimit) { try { loadLatestLimit(); } catch (_) {} }
    snap = latestLimit;
    snapId = (latestLimit && latestLimit.id) || '';
    if (!snap) {
      for (let i = lids.length - 1; i >= 0; i--) {
        const s = readLimit(lids[i]);
        if (s) { snap = s; snapId = lids[i]; break; }
      }
    }
  }
  if (!snap) return { ok: false, error: '还没有连板情绪快照，收盘快照生成后再试' };
  const tradeDay = limitDayFromYmd(snap.tradeDate) || (snapId ? snapId.slice(0, 10) : dateKey(new Date()));
  const sent = snap.sentiment || {};
  const ladder = (Array.isArray(sent.ladder) ? sent.ladder : []).map((lv) => ({
    streak: Number(lv.streak) || 0,
    count: Number(lv.count) || (Array.isArray(lv.stocks) ? lv.stocks.length : 0),
    stocks: (Array.isArray(lv.stocks) ? lv.stocks : []).slice(0, 12).map((x) => ({
      code: x.code || '', name: x.name || '', streak: x.streak || lv.streak || 0,
      statLabel: x.statLabel || '', boardType: x.boardType || '', reason: x.reason || '',
    })),
  }));
  const themes = (Array.isArray(sent.themes) ? sent.themes : [])
    .filter((t) => t && t.theme && t.theme !== '其他')
    .slice(0, 6)
    .map((t) => ({ theme: t.theme, count: t.count || 0, maxStreak: t.maxStreak || 0 }));

  // 当日热榜：优先 15:00 档，否则当天最后一档
  const allIds = listRecordIds();
  const dayIds = allIds.filter((id) => id.slice(0, 10) === tradeDay);
  let recId = dayIds.find((id) => id.endsWith('_15-00')) || dayIds[dayIds.length - 1] || '';
  let rec = recId ? readRecord(recId) : null;
  if (!rec && allIds.length) {
    const lastId = allIds[allIds.length - 1];
    if (lastId.slice(0, 10) === tradeDay) { recId = lastId; rec = readRecord(lastId); }
  }
  const rows = (rec && Array.isArray(rec.rows)) ? rec.rows : [];
  const pick = (r) => ({
    rank: r.rank != null ? Number(r.rank) : null,
    ticker: String(r.ticker || ''),
    name: String(r.name || ''),
    price: r.price != null && isFinite(Number(r.price)) ? Number(r.price) : null,
    changePct: r.changePct != null && isFinite(Number(r.changePct)) ? Number(r.changePct) : null,
    heat: r.heat != null && isFinite(Number(r.heat)) ? Number(r.heat) : null,
  });
  const hot = rows.slice(0, 10).map(pick);

  // 前一交易日热榜（对比新进/跌出前 10）
  const recDays = Array.from(new Set(allIds.map((id) => id.slice(0, 10)))).filter((d) => d < tradeDay).sort();
  const prevDay = recDays[recDays.length - 1] || '';
  let prevRows = [];
  if (prevDay) {
    const pIds = allIds.filter((id) => id.slice(0, 10) === prevDay);
    const pid = pIds.find((id) => id.endsWith('_15-00')) || pIds[pIds.length - 1];
    const prec = pid ? readRecord(pid) : null;
    prevRows = (prec && Array.isArray(prec.rows)) ? prec.rows : [];
  }
  const curRankByTicker = new Map();
  rows.forEach((r, i) => { curRankByTicker.set(String(r.ticker || ''), i + 1); });
  const prevTop = prevRows.slice(0, 10).map((r, i) => ({ ticker: String(r.ticker || ''), name: String(r.name || ''), prevRank: i + 1 }));
  const prevTopSet = new Set(prevTop.map((x) => x.ticker));
  const curTopSet = new Set(hot.map((r) => r.ticker));
  const newTop10 = prevRows.length ? hot.filter((r) => !prevTopSet.has(r.ticker)) : [];
  const dropTop10 = prevRows.length
    ? prevTop.filter((x) => !curTopSet.has(x.ticker)).map((x) => ({
        ticker: x.ticker, name: x.name, prevRank: x.prevRank, rank: curRankByTicker.get(x.ticker) || null,
      }))
    : [];
  const wd = new Date(`${tradeDay}T12:00:00+08:00`).getDay();
  return {
    ok: true,
    date: tradeDay,
    weekday: '周' + '日一二三四五六'[wd],
    snapshotId: snapId || snap.id || '',
    snapshotAt: snap.capturedAt || '',
    sentiment: {
      limitUp: sent.limitUp != null ? sent.limitUp : (snap.limitUp || []).length,
      limitDown: sent.limitDown != null ? sent.limitDown : (snap.down || []).length,
      brokenCount: sent.brokenCount != null ? sent.brokenCount : (snap.broken || []).length,
      brokenRate: sent.brokenRate != null ? sent.brokenRate : null,
      maxStreak: sent.maxStreak != null ? sent.maxStreak : null,
      promotionRate: sent.promotionRate != null ? sent.promotionRate : null,
      yesterdayLimitUpCount: sent.yesterdayLimitUpCount != null ? sent.yesterdayLimitUpCount : null,
      premium: sent.premium != null ? sent.premium : null,
      premiumWinRate: sent.premiumWinRate != null ? sent.premiumWinRate : null,
      streakPremium: sent.streakPremium != null ? sent.streakPremium : null,
      score: sent.score != null ? sent.score : null,
    },
    ladder, themes,
    hot: { recordId: recId, capturedAt: (rec && rec.capturedAt) || '', rows: hot },
    changes: {
      prevDay,
      prevHotId: prevDay ? (allIds.filter((id) => id.slice(0, 10) === prevDay).find((id) => id.endsWith('_15-00')) || allIds.filter((id) => id.slice(0, 10) === prevDay).slice(-1)[0] || '') : '',
      newTop10, dropTop10,
    },
    generatedAt: nowIso(),
  };
}

async function handleApi(req, res, url) {
  const p = url.pathname;

  if (p === '/api/fonts' && req.method === 'GET') {
    if (!_fontsCache || Date.now() - _fontsCacheAt > 3600000) {
      // 优先读固化清单（以登录用户身份枚举，含中文系统字体；服务以 SYSTEM 运行时读不到 HKCU 用户字体）
      let fixed = null;
      try {
        const fp = path.join(DATA_DIR, 'font-list.json');
        if (fs.existsSync(fp)) {
          const j = JSON.parse(fs.readFileSync(fp, 'utf8'));
          if (j && Array.isArray(j.fonts) && j.fonts.length) fixed = j.fonts;
        }
      } catch (e) { /* 忽略 */ }
      const sysFonts = listSystemFonts();
      const merged = new Set();
      (fixed || []).forEach((f) => merged.add(f));
      sysFonts.forEach((f) => merged.add(f));
      _fontsCache = Array.from(merged).sort((a, b) => a.localeCompare(b, 'zh-CN'));
      _fontsCacheAt = Date.now();
    }
    return sendJson(res, 200, { ok: true, count: _fontsCache.length, fonts: _fontsCache, source: 'system-registry' });
  }

  if (p === '/api/autostart' && req.method === 'GET') {
    return sendJson(res, 200, Object.assign({ ok: true }, getAutostartState()));
  }
  if (p === '/api/autostart' && req.method === 'POST') {
    try {
      const body = await readBody(req);
      const out = setAutostart(body && body.enabled === true);
      return sendJson(res, out.ok ? 200 : 500, out);
    } catch (e) {
      return sendJson(res, 400, { ok: false, error: e.message || '请求失败' });
    }
  }

  if (p === '/api/status' && req.method === 'GET') {
    const ids = listRecordIds();
    const latestId = ids[ids.length - 1];
    let lastAt = lastCaptureAt;
    if (!lastAt && latestId) {
      const rec = readRecord(latestId);
      lastAt = (rec && rec.capturedAt) || latestId;
    }
    const hours = new Set(ids.map((id) => id.slice(0, 13)));
    const auto = getAutostartStateCached();
    const cov7 = computeCoverage(7);
    const hourlyLimitIds = listHourlyLimitIds();
    return sendJson(res, 200, {
      ok: true,
      version: VERSION,
      port: actualPort,
      host: cfg.host,
      dataDir: DATA_DIR,
      configured: !!cfg.apiKey,
      keyHint: keyHint(cfg.apiKey),
      period: cfg.period || 'hour',
      limit: cfg.limit || 100,
      running: !!cfg.apiKey,
      capturing,
      lastCaptureAt: lastAt || null,
      lastError,
      consecutiveFailures,
      recordCount: ids.length,
      recordedHours: hours.size,
      nextCaptureAt: nextCaptureAt.toISOString(),
      nextCaptureLocal: `${dateKey(nextCaptureAt)} ${timeStr(nextCaptureAt)}`,
      serverTime: nowIso(),
      autoCatchUp: !!cfg.autoCatchUp,
      autoCapture: cfg.autoCapture !== false,
      autostart: auto.enabled,
      autostartMode: auto.mode,
      autostartBootLevel: auto.bootLevel,
      autostartStale: false,
      autostartDetail: auto.detail,
      autostartSupported: auto.supported,
      coverage7d: { total: cov7.total, covered: cov7.covered, missingCount: cov7.missingCount, coverage: cov7.coverage },
      hourlyLimitCount: hourlyLimitIds.length,
      hourlyLimitLatest: hourlyLimitIds[hourlyLimitIds.length - 1] || null,
      // 精确连板从这里开始有（更早的档只能按收盘池推断），让“哪档是精确值”可查
      hourlyLimitFrom: hourlyLimitIds[0] || null,
      backup: backupStatus(),
    });
  }

  if (p === '/api/ui-stamp' && req.method === 'GET') {
    return sendJson(res, 200, { ok: true, stamp: uiStamp() });
  }

  if (p === '/api/coverage' && req.method === 'GET') {
    const days = parseInt(url.searchParams.get('days') || '0', 10) || 0;
    return sendJson(res, 200, Object.assign({ ok: true }, computeCoverage(days)));
  }

  // 手动触发一次备份（不传 date 就是今天）；日常由 tick 在 03:20 后自动跑
  if (p === '/api/backup' && req.method === 'POST') {
    const started = startBackup(new Date());
    invalidateStorageCache();
    return sendJson(res, 200, { ok: true, started, backup: backupStatus() });
  }

  // 存储看板：各目录大小/文件数/日期范围 + 磁盘余量 + 备份占用 + 分时归档计划
  if (p === '/api/storage' && req.method === 'GET') {
    try {
      const out = await getStorageSnapshot(url.searchParams.get('refresh') === '1');
      return sendJson(res, 200, out);
    } catch (e) {
      return sendJson(res, 500, { ok: false, error: String((e && e.message) || e) });
    }
  }

  // 备份恢复：body.apply=false（默认）= dry-run 预览；apply=true 才真正恢复
  if (p === '/api/backup/restore' && req.method === 'POST') {
    if (!sameOriginOk(req)) return sendJson(res, 403, { ok: false, error: '非法来源' });
    let body;
    try { body = await readBody(req, 8 * 1024); } catch (e) { return sendJson(res, 400, { ok: false, error: '请求体读取失败' }); }
    const name = String((body && body.name) || '').trim();
    if (!name) return sendJson(res, 400, { ok: false, error: '缺少备份文件名' });
    if (body && body.apply === true) {
      const r = await restoreApply(name);
      return sendJson(res, r.ok ? 200 : 400, r);
    }
    const r = await restorePreview(name);
    return sendJson(res, r.ok ? 200 : 400, r);
  }

  // 历史分时归档：手动触发（保留期取配置 minuteKeepDays）；状态查询与导入状态分开
  if (p === '/api/minute/archive/status' && req.method === 'GET') {
    return sendJson(res, 200, Object.assign({ ok: true }, minuteArchive.getStatus(), {
      policy: { minuteKeepDays: minuteKeepDays(), minuteArchiveAuto: cfg.minuteArchiveAuto !== false },
    }));
  }
  if (p === '/api/minute/archive' && req.method === 'POST') {
    if (!sameOriginOk(req)) return sendJson(res, 403, { ok: false, error: '非法来源' });
    let body;
    try { body = await readBody(req, 8 * 1024); } catch (e) { return sendJson(res, 400, { ok: false, error: '请求体读取失败' }); }
    const curKeep = minuteKeepDays();
    const keepDays = daysValue(body && body.keepDays, curKeep);
    const patch = {};
    if (body && body.keepDays != null && keepDays !== curKeep) patch.minuteKeepDays = keepDays;
    if (body && typeof body.auto === 'boolean' && body.auto !== (cfg.minuteArchiveAuto !== false)) patch.minuteArchiveAuto = body.auto;
    if (Object.keys(patch).length) { saveConfig(patch); log('🗜️ 分时归档策略已更新：' + JSON.stringify(patch)); }
    if (body && body.planOnly === true) {
      try {
        const plan = await minuteArchive.planArchive({ minuteDir: MINUTE_DIR, keepDays, withSizes: false });
        return sendJson(res, 200, { ok: true, plan: { keepDays, totalDates: plan.totalDates, cutoffDate: plan.cutoffDate, oldDates: plan.oldDates, oldFiles: plan.oldFiles, oldBytes: plan.oldBytes, codes: plan.codes, archiveFiles: plan.archiveFiles, totalFiles: plan.totalFiles, totalBytes: plan.totalBytes } });
      } catch (e) {
        return sendJson(res, 500, { ok: false, error: String((e && e.message) || e) });
      }
    }
    try {
      maybeAutoArchiveMinutes({ force: true });
      return sendJson(res, 200, { ok: true, started: true, status: minuteArchive.getStatus() });
    } catch (e) {
      return sendJson(res, 400, { ok: false, error: String((e && e.message) || e) });
    }
  }

  // 每日健康巡检记录 + 当前实时体检（设置页数据健康区块用）
  if (p === '/api/health-log' && req.method === 'GET') {
    const days = Math.max(1, Math.min(60, parseInt(url.searchParams.get('days') || '14', 10) || 14));
    return sendJson(res, 200, {
      ok: true,
      logs: readHealthLogs(days),
      current: computeDataHealth(false),
      checkAll: readCheckAllResult(),
      archiveRunning: !!minuteArchive.getStatus().running,
    });
  }

  // 收盘复盘长图数据（日期可选；不传取最新收盘快照对应的交易日）
  if (p === '/api/review' && req.method === 'GET') {
    return sendJson(res, 200, buildReviewPayload(url.searchParams.get('date') || ''));
  }

  // 数据体检：一次看清本地回看数据是否完整（记录/时点快照/损坏文件/近7天整点覆盖）
  // 全量读 1300+ 文件较慢，computeDataHealth() 按目录签名缓存 60 秒；?fresh=1 强制重算
  if (p === '/api/data-health' && req.method === 'GET') {
    const out = computeDataHealth(url.searchParams.get('fresh') === '1');
    return sendJson(res, 200, out);
  }

  // ---- 个股日 K（点击榜单明细里的股票用；days=0 表示取全部历史）----
  if (p === '/api/kline' && req.method === 'GET') {
    let code = (url.searchParams.get('code') || '').trim().toUpperCase();
    if (/^[0-9]{6}$/.test(code)) code = code + (code[0] === '6' ? '.SH' : (/^[489]/.test(code) ? '.BJ' : '.SZ'));
    const daysRaw = parseInt(url.searchParams.get('days') || '0', 10);
    const days = Number.isFinite(daysRaw) ? daysRaw : 0;
    if (!/^[0-9]{6}\.(SH|SZ|BJ)$/.test(code)) return sendJson(res, 200, { ok: false, error: '股票代码格式不对' });
    if (!cfg.apiKey) return sendJson(res, 200, { ok: false, error: '未配置 API Key' });
    /* 60 秒短缓存：上一名/下一名来回点、关掉重开，不用每次都等上游 */
    const ck = code + '|' + days;
    const cached = klineCache.get(ck);
    if (cached && Date.now() - cached.ts < 60000) return sendJson(res, 200, cached.payload);
    const end = Date.now();
    // 全部：往前取 9 年（接口能给出的极限）；指定天数则按 1.7 倍自然日折算
    const start = days > 0 ? end - Math.ceil(days * 1.7) * 86400000 : end - 9 * 365 * 86400000;
    const base = { thscode: code, interval: '1d', start: String(start), end: String(end) };
    let adjust = 'forward';   /* 首选源就是前复权；降级到新浪时改成 none，前端据此提示 */
    let lastErr = null;
    try {
      let data = null;
      try {
        /* 首选源最多等 12 秒；超时/失败就换不复权再给 8 秒，不能像以前那样两轮 25 秒干等 */
        data = await apiGet(API_HIST_PRICES, Object.assign({ adjust: 'forward' }, base), cfg.apiKey, 12000);
      } catch (e1) {
        lastErr = e1;
        try {
          data = await apiGet(API_HIST_PRICES, base, cfg.apiKey, 8000);
          lastErr = null;
        } catch (e2) {
          lastErr = e2;
          /* 两次都挂了先不抛：下面还有东财、新浪两层兜底 */
        }
      }
      let items = ((data && data.item) || [])
        .map((it) => ({
          t: Number(it.date_ms),
          o: Number(it.open_price),
          h: Number(it.high_price),
          l: Number(it.low_price),
          c: Number(it.close_price),
          v: it.volume != null ? Number(it.volume) : it.turnover != null ? Number(it.turnover) : 0,
        }))
        .filter((x) => x.t && isFinite(x.c) && x.c > 0)
        .sort((a, b) => a.t - b.t);
      if (!items.length) {
        /* 东财前复权兜底：首选源挂掉时，这里必须同口径（fqt=1），
           否则除权票的 K 线会多一根断层，均线跟着全歪 */
        try {
          const bareK = code.slice(0, 6);
          const secidK = (code.endsWith('.SH') ? '1.' : (/^[489]/.test(bareK) ? '0.' : '0.')) + bareK;
          const bD = new Date(start), eD = new Date(end);
          const fmtK = (d2) => '' + d2.getFullYear() + String(d2.getMonth() + 1).padStart(2, '0') + String(d2.getDate()).padStart(2, '0');
          const j2 = await fetch(
            'https://push2his.eastmoney.com/api/qt/stock/kline/get?secid=' + secidK +
            '&fields1=f1,f2,f3,f4,f5&fields2=f51,f52,f53,f54,f55,f56,f57&fqt=1&klt=101&beg=' +
            fmtK(bD) + '&end=' + fmtK(eD),
            { headers: { Referer: 'https://quote.eastmoney.com/', 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(12000) }
          ).then((r) => r.json());
          const kl2 = (j2 && j2.data && j2.data.klines) || [];
          items = kl2.map((s) => {
            const a = s.split(',');
            const dt = a[0].slice(0, 10).split('-');
            return {
              t: new Date(+dt[0], +dt[1] - 1, +dt[2]).getTime(),
              o: +a[1], c: +a[2], h: +a[3], l: +a[4],
              v: Math.round((+a[5] || 0) / 100),
            };
          }).filter((x) => x.t && isFinite(x.c) && x.c > 0).sort((x, y) => x.t - y.t);
        } catch { /* 东财也挂就继续往下 */ }
      }
      if (!items.length) {
        /* 最后兜底：新浪日线（不复权，约 3 年），返回体里标清楚，前端据此不宣称是前复权 */
        const sym = (code.endsWith('.SH') ? 'sh' : 'sz') + code.slice(0, 6);
        try {
          const txt = await fetch('https://vip.stock.finance.sina.com.cn/quotes_service/api/json_v2.php/CN_MarketData.getKLineData?symbol=' + sym + '&scale=240&ma=no&datalen=800', {
            headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://finance.sina.com.cn/' },
            signal: AbortSignal.timeout(9000),
          }).then((r) => r.text());
          let sa = null;
          try { sa = JSON.parse(txt); } catch { sa = JSON.parse(txt.replace(/([{,])(\w+):/g, '$1"$2":').replace(/'/g, '"')); }
          if (Array.isArray(sa)) {
            items = sa.map((it) => {
              const d = String(it.day || '').slice(0, 10).split('-');
              return {
                t: new Date(+d[0], +d[1] - 1, +d[2]).getTime(),
                o: +it.open, h: +it.high, l: +it.low, c: +it.close,
                v: Math.round((+it.volume || 0) / 100),
              };
            }).filter((x) => x.t && isFinite(x.c) && x.c > 0);
            if (items.length) adjust = 'none';
          }
        } catch { /* 新浪也不给就返回空，前端还有官方接口这一层 */ }
      }
      /* 三层兜底全空：首选源有错就把原始错误带回去，前端能显示具体原因和重试 */
      if (!items.length && lastErr) throw lastErr;
      if (days > 0) items = items.slice(-days);
      const payload = { ok: true, code, days: items.length, adjust: adjust, items };
      if (items.length) {
        klineCache.set(ck, { ts: Date.now(), payload });
        if (klineCache.size > 200) {
          /* Map 按插入顺序迭代，删掉最老的，防止内存无限涨 */
          const oldest = klineCache.keys().next().value;
          if (oldest != null) klineCache.delete(oldest);
        }
      }
      return sendJson(res, 200, payload);
    } catch (e) {
      return sendJson(res, 200, { ok: false, error: e.message });
    }
  }

  // ---- 个股分时（当日/近5日走东财 trends2，更早走 5 分钟 K 聚合；收盘后落盘，越用越长）----
  // ---- 历史分时导入（设置页）：读取本机通达信 vipdoc/.lc1，后台逐只写 data/minute ----
  if (p === '/api/minute/import/status' && req.method === 'GET') {
    return sendJson(res, 200, Object.assign({ ok: true }, minuteImport.getStatus(), { auto: minuteAutoInfo() }));
  }
  if (p === '/api/minute/import/auto' && req.method === 'POST') {
    if (!sameOriginOk(req)) return sendJson(res, 403, { ok: false, error: '非法来源' });
    let body;
    try {
      body = await readBody(req, 8 * 1024);
    } catch (e) {
      return sendJson(res, 400, { ok: false, error: '请求体读取失败' });
    }
    const enabled = !!body.enabled;
    let pth = body.path !== undefined ? String(body.path || '').trim() : (cfg.minutePath || '');
    if (enabled) {
      try { pth = minuteImport.resolveVipdoc(pth); }
      catch (e) { return sendJson(res, 400, { ok: false, error: String((e && e.message) || e) }); }
    }
    const patch = { minuteAuto: enabled, minuteAutoLastError: '' };
    if (pth !== (cfg.minutePath || '')) {
      Object.assign(patch, {
        minutePath: pth,
        minuteAutoLastDate: '',
        minuteAutoLastAt: 0,
        minuteAutoLastWritten: 0,
        minuteAutoLastUpToDate: 0,
      });
    }
    saveConfig(patch);
    minuteAutoLastScanAt = 0;
    log(`📥 每日自动导入历史分时：${enabled ? '开启（' + pth + '）' : '关闭'}`);
    if (enabled) tick().catch(() => {});
    return sendJson(res, 200, { ok: true, auto: minuteAutoInfo() });
  }
  if (p === '/api/minute/import' && req.method === 'POST') {
    if (!sameOriginOk(req)) return sendJson(res, 403, { ok: false, error: '非法来源' });
    let body;
    try {
      body = await readBody(req, 64 * 1024);
    } catch (e) {
      return sendJson(res, 400, { ok: false, error: '请求体读取失败' });
    }
    try {
      const rawPath = String(body.path || '').trim();
      const st = minuteImport.startImport({
        path: rawPath,
        all: !!body.all,
        force: !!body.force,
        codes: body.codes || '',
        limit: body.limit || 0,
        outDir: MINUTE_DIR,
        archiveDir: MINUTE_ARCHIVE_DIR,
      });
      if (rawPath && rawPath !== (cfg.minutePath || '')) {
        saveConfig({ minutePath: rawPath, minuteAutoLastDate: '', minuteAutoLastAt: 0, minuteAutoLastWritten: 0, minuteAutoLastUpToDate: 0, minuteAutoLastError: '' });
        minuteAutoLastScanAt = 0;
      }
      log(`📥 开始导入历史分时：${st.path}（${st.total} 只）`);
      return sendJson(res, 200, { ok: true, started: true, status: st });
    } catch (e) {
      return sendJson(res, 400, { ok: false, error: String((e && e.message) || e) });
    }
  }

  // CSV 导入（设置页）：支持 iFinD/Choice/通达信导出的 CSV 文件或目录，与 import-minute.py --csv 同口径
  if (p === '/api/minute/import-csv' && req.method === 'POST') {
    if (!sameOriginOk(req)) return sendJson(res, 403, { ok: false, error: '非法来源' });
    let body;
    try { body = await readBody(req, 64 * 1024); } catch (e) { return sendJson(res, 400, { ok: false, error: '请求体读取失败' }); }
    try {
      const st = minuteImport.startCsvImport({
        path: String(body.path || '').trim(),
        force: !!body.force,
        volUnit: body.volUnit === 'lot' ? 'lot' : 'share',
        gran: body.gran === 5 ? 5 : 1,
        outDir: MINUTE_DIR,
        archiveDir: MINUTE_ARCHIVE_DIR,
      });
      log(`📥 开始导入 CSV 分时：${st.path}（${st.total} 个文件）`);
      return sendJson(res, 200, { ok: true, started: true, status: st });
    } catch (e) {
      return sendJson(res, 400, { ok: false, error: String((e && e.message) || e) });
    }
  }

  if (p === '/api/minute' && req.method === 'GET') {
    let code = (url.searchParams.get('code') || '').trim().toUpperCase();
    /* 前端部分页面只传 6 位纯代码，这里统一补市场后缀，别再让它退化去直连 */
    if (/^[0-9]{6}$/.test(code)) code = code + (code[0] === '6' ? '.SH' : (/^[489]/.test(code) ? '.BJ' : '.SZ'));
    const dateRaw = (url.searchParams.get('date') || '').replace(/\D/g, '').slice(0, 8);
    if (!/^[0-9]{6}\.(SH|SZ|BJ)$/.test(code)) return sendJson(res, 200, { ok: false, error: '股票代码格式不对' });
    const nowD = new Date();
    const todayKey = '' + nowD.getFullYear() + String(nowD.getMonth() + 1).padStart(2, '0') + String(nowD.getDate()).padStart(2, '0');
    const wantKey = dateRaw || todayKey;
    const bare = code.slice(0, 6);
    const secid = (code.endsWith('.SH') ? '1.' : '0.') + bare;
    const MIN_DIR = path.join(DATA_DIR, 'minute', code);
    const cacheFile = path.join(MIN_DIR, wantKey + '.json');
    const EM_HEADERS = { Referer: 'https://quote.eastmoney.com/', 'User-Agent': 'Mozilla/5.0' };
    /* 东财偶发 socket hang up，隔 350ms 重试一次基本就过 */
    const emGet = async (u, ms) => {
      for (let i = 0; i < 2; i++) {
        try {
          return await fetch(u, { headers: EM_HEADERS, signal: AbortSignal.timeout(ms) }).then((r) => r.json());
        } catch {
          if (i === 0) await new Promise((r) => setTimeout(r, 350));
        }
      }
      return null;
    };
    /* 东财夜里会清盘口（22:00 后基本全断），新浪的 5 分钟 K 还在，作为兜底源 */
    const sinaGet = async (u, ms) => {
      try {
        const txt = await fetch(u, {
          headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://finance.sina.com.cn/' },
          signal: AbortSignal.timeout(ms),
        }).then((r) => r.text());
        try { return JSON.parse(txt); }
        catch { return JSON.parse(txt.replace(/([{,])(\w+):/g, '$1"$2":').replace(/'/g, '"')); }
      } catch { return null; }
    };

    // 分钟 -> 0..240 序号（9:30 起；午休不计）
    const minIdx = (t) => {
      if (t >= 570 && t <= 690) return t - 570;      // 09:30-11:30
      if (t >= 780 && t <= 900) return 120 + (t - 780); // 13:00-15:00
      return -1;
    };

    /* 板块涨跌停幅度。历史上「昨收被写成别的交易日的收盘」会让涨跌幅离谱，
       校验阈值时放宽 3 个点，避免把正常的一字板/复牌日误判成脏缓存 */
    const limitPctOf = (cd, nm) => {
      const c = String(cd || '').split('.')[0];
      const n = String(nm || '').toUpperCase();
      if (n.indexOf('ST') >= 0) return 0.05;
      if (c.indexOf('30') === 0 || c.indexOf('68') === 0) return 0.2;
      if (c.indexOf('8') === 0 || c.indexOf('4') === 0 || c.indexOf('920') === 0) return 0.3;
      return 0.1;
    };
    /* 昨收自检：pre 与首点偏离超过板块幅度+3%，判定为脏数据，
       宁可丢掉 pre 让它重取，也不要把错的分时百分比画给用户。
       pre 缺失同样算脏：0 轴就是昨收，没有它整张分时图的涨跌幅全是错的，
       以前这里对 null 返回 false，导致「pre 为空」的缓存永远命中、永远补不上。 */
    const preLooksBad = (obj) => {
      if (!obj || !obj.points || !obj.points.length) return false;
      /* 本地导入的历史分时（scripts\import-minute.py：src=tdx/csv）自己已经校验过昨收：
         次新股上市前 5 日不设涨跌幅、除权日的真实昨收本来就会大幅偏离前收盘，
         再按停板幅度判脏会把正常缓存丢掉，所以导入数据直接信任 */
      if (obj.src === 'tdx' || obj.src === 'csv') return false;
      const pre = Number(obj.pre);
      const p0 = Number(obj.points[0] && obj.points[0].p);
      if (!isFinite(pre) || pre <= 0) return true;
      if (!isFinite(p0) || p0 <= 0) return false;
      return Math.abs(p0 - pre) / pre > limitPctOf(code, obj.name) + 0.03;
    };

    /* 历史日直接用缓存；今天 15:05 之后落的盘也直接用——
       夜里东财清盘口，再去实时请求只会变慢变空 */
    const hhmmNow = nowD.getHours() * 100 + nowD.getMinutes();
    if (fs.existsSync(cacheFile)) {
      try {
        const cached = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
        /* 脏缓存（昨收被写成别的交易日收盘）直接作废，走下面的重取分支 */
        if (cached && cached.ok && cached.points && cached.points.length && !preLooksBad(cached) &&
            (wantKey !== todayKey || hhmmNow >= 1505)) return sendJson(res, 200, cached);
      } catch { /* 缓存坏了就重取 */ }
    }
    /* 超出保留期的旧日文件可能已被按月归档（data\minute-archive），先回查归档再走在线源 */
    if (!fs.existsSync(cacheFile)) {
      const arch = minuteArchive.readArchivedDay(MINUTE_ARCHIVE_DIR, code, wantKey);
      if (arch && arch.ok && Array.isArray(arch.points) && arch.points.length && !preLooksBad(arch)) {
        return sendJson(res, 200, arch);
      }
    }

    try {
      let out = null;
      // ① 近 5 个交易日：trends2 原生 1 分钟（带均价）
      const trJson = await emGet(
        'https://push2his.eastmoney.com/api/qt/stock/trends2/get?secid=' + secid +
        '&fields1=f1,f2,f3,f4,f5,f6,f7,f8&fields2=f51,f52,f53,f54,f55,f56,f57,f58&iscr=0&ndays=5', 9000);
      const tr = (trJson && trJson.data && trJson.data.trends) || [];
      if (tr.length) {
        const pts = [];
        for (const line of tr) {
          const a = line.split(',');
          const dt = (a[0] || '').trim();
          if (dt.slice(0, 10).replace(/-/g, '') !== wantKey) continue;
          const m = minIdx(Number(dt.slice(11, 13)) * 60 + Number(dt.slice(14, 16)));
          if (m < 0) continue;
          pts.push({
            m: m, p: Number(a[2]), avg: Number(a[7]) || null,
            v: Number(a[5]) || 0, amt: Number(a[6]) || 0, o: Number(a[1]) || null, h: Number(a[3]), l: Number(a[4]),
          });
        }
        pts.sort((x, y) => x.m - y.m);
        if (pts.length) {
          /* trends2 的 preClose 是「最新交易日」的昨收，切历史日时直接拿来用会串日期
             （红太阳 12-07 就因此被写成 12-10 的 5.59，涨跌幅从 -1.72% 变成 -14.67%）。
             只有取今天时才能信 preClose，历史日必须自己找前一交易日收盘。 */
          let pre = null;
          if (wantKey === todayKey) pre = Number(trJson.data.preClose) || null;
          if (!pre) {
            /* 东财 kline/get 在本机经常 socket hang up（实测直连就 hang up），
               别再拿 7 秒超时赌它。trends2 一次返回 5 个交易日，
               目标日之前最后一个点就是前一交易日的收盘，纯本地计算、零额外请求。 */
            for (const line of tr) {
              const dk2 = (line.split(',')[0] || '').trim().slice(0, 10).replace(/-/g, '');
              if (dk2 >= wantKey) break;
              const c2 = Number(line.split(',')[2]);
              if (c2 > 0) pre = c2;
            }
          }
          out = {
            ok: true, code: code, date: wantKey,
            pre: pre, gran: 1, points: pts,
          };
        }
      }

      // ② 更早：5 分钟 K 聚合（免费源可回溯约 1.5 个月），均价用累计成交额/累计成交量
      if (!out) {
        /* 东财这个接口带 end+lmt 会直接 socket hang up，只能用 beg+end；
           分时价格要和当日实际价、昨收、涨跌停价对齐，所以用不复权 fqt=0 */
        const begD = new Date(Number(wantKey.slice(0, 4)), Number(wantKey.slice(4, 6)) - 1, Number(wantKey.slice(6, 8)));
        begD.setDate(begD.getDate() - 30);
        const begKey = '' + begD.getFullYear() + String(begD.getMonth() + 1).padStart(2, '0') + String(begD.getDate()).padStart(2, '0');
        const kJson = await emGet(
          'https://push2his.eastmoney.com/api/qt/stock/kline/get?secid=' + secid +
          '&fields1=f1,f2,f3,f4,f5&fields2=f51,f52,f53,f54,f55,f56,f57&fqt=0&klt=5&beg=' + begKey + '&end=' + wantKey, 9000);
        const kl = (kJson && kJson.data && kJson.data.klines) || [];
        const pts = [];
        let cumVol = 0, cumAmt = 0;
        for (const s of kl) {
          const a = s.split(',');
          const dt = a[0];
          if (dt.slice(0, 10).replace(/-/g, '') !== wantKey) continue;
          const m = minIdx(Number(dt.slice(11, 13)) * 60 + Number(dt.slice(14, 16)));
          if (m < 0) continue;
          const vol = Number(a[5]) || 0, amt = Number(a[6]) || 0;
          cumVol += vol; cumAmt += amt;
          pts.push({
            m: m, p: Number(a[2]), o: Number(a[1]) || null, h: Number(a[3]), l: Number(a[4]), v: vol, amt: amt,
            // 量单位是「手」，额单位是「元」，均价要 ×100 还原
            avg: cumVol > 0 ? Math.round((cumAmt / (cumVol * 100)) * 1000) / 1000 : null,
          });
        }
        if (pts.length) {
          /* 昨收同样别赌 kline/get（本机直连 hang up）：
             kl 是 begKey~wantKey 的 5 分钟 K，目标日之前最后一个交易日的收盘就是昨收 */
          let pre = null;
          for (const s of kl) {
            const a2 = s.split(',');
            const dk2 = (a2[0] || '').slice(0, 10).replace(/-/g, '');
            if (dk2 >= wantKey) break;
            const c2 = Number(a2[2]);
            if (c2 > 0) pre = c2;
          }
          out = { ok: true, code: code, date: wantKey, pre: pre, gran: 5, points: pts };
        }
      }

      // ③ 兜底：新浪 5 分钟 K（夜间东财清盘口时还能用，回溯约 1 个月）
      if (!out) {
        const sym = (code.endsWith('.SH') ? 'sh' : 'sz') + bare;
        const SA = 'https://vip.stock.finance.sina.com.cn/quotes_service/api/json_v2.php/CN_MarketData.getKLineData?symbol=' + sym;
        const arr = (await sinaGet(SA + '&scale=5&ma=no&datalen=260', 9000)) || [];
        const pts = [];
        if (Array.isArray(arr)) {
          for (const it of arr) {
            const dt = String(it.day || '');
            if (dt.slice(0, 10).replace(/-/g, '') !== wantKey) continue;
            const m = minIdx(Number(dt.slice(11, 13)) * 60 + Number(dt.slice(14, 16)));
            if (m < 0) continue;
            pts.push({
              m: m, p: Number(it.close), o: Number(it.open) || null, h: Number(it.high), l: Number(it.low),
              v: Math.round((Number(it.volume) || 0) / 100), avg: null,
              // 新浪 5 分钟 K 不给成交额，用均价×手数×100 估一个，量级够用
              amt: Math.round((Number(it.volume) || 0) * Number(it.close)),
            });
          }
        }
        if (pts.length) {
          pts.sort((x, y) => x.m - y.m);
          let pre = null;
          /* 昨收优先用实时快照：新浪日线是复权价，转增/除权过的票会偏（如红太阳 5.41 vs 实际 5.59）。
             实时快照只有"今天"的口径，历史日期必须回退日线。 */
          if (wantKey === todayKey) try {
            const hq = await fetch('https://hq.sinajs.cn/list=' + sym, {
              headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://finance.sina.com.cn/' },
              signal: AbortSignal.timeout(6000),
            }).then((r) => r.text());
            const mm = hq.match(/="([^"]*)"/);
            if (mm) {
              const pv = Number(mm[1].split(',')[2]);
              if (isFinite(pv) && pv > 0) pre = pv;
            }
          } catch { /* 快照拿不到就退回日线 */ }
          if (!pre) try {
            const dv = (await sinaGet(SA + '&scale=240&ma=no&datalen=8', 7000)) || [];
            if (Array.isArray(dv)) {
              const hit = dv.findIndex((x) => String(x.day || '').slice(0, 10).replace(/-/g, '') === wantKey);
              if (hit > 0) pre = Number(dv[hit - 1].close) || null;
            }
          } catch { /* 昨收拿不到就让前端用首点近似 */ }
          out = { ok: true, code: code, date: wantKey, pre: pre, gran: 5, points: pts, src: 'sina' };
        }
      }

      if (!out) {
        return sendJson(res, 200, {
          ok: false,
          error: '该日期没有分时数据（免费源可回溯约 1.5 个月，更早的日期会随每日缓存逐步积累）',
        });
      }

      // 已收盘的日子落盘，之后永久可读
      const hhmm = nowD.getHours() * 100 + nowD.getMinutes();
      if ((wantKey !== todayKey || hhmm >= 1505) && out.points.length >= 20) {
        try {
          fs.mkdirSync(MIN_DIR, { recursive: true });
          /* 落盘前再自检一次：pre 明显串了日期就存 null，
             避免脏值被永久固化（历史缓存就是这么把 -1.72% 变成 -14.67% 的） */
          const toSave = preLooksBad(out) ? Object.assign({}, out, { pre: null, preBad: true }) : out;
          fs.writeFileSync(cacheFile, JSON.stringify(toSave));
        } catch { /* 落盘失败不影响返回 */ }
      }
      return sendJson(res, 200, out);
    } catch (e) {
      return sendJson(res, 200, { ok: false, error: e.message });
    }
  }

  // ---- 删除记录（单条 / 批量）----
  if (p === '/api/records/delete' && req.method === 'POST') {
    if (!sameOriginOk(req)) return sendJson(res, 403, { ok: false, error: '非法来源' });
    let body;
    try {
      body = await readBody(req, 4 * 1024 * 1024);
    } catch (e) {
      return sendJson(res, 400, { ok: false, error: e.message });
    }
    const ids = Array.isArray(body.ids) ? body.ids : [];
    let deleted = 0;
    let missing = 0;
    let bad = 0;
    for (const id of ids) {
      const file = recordFilePath(id);
      if (!file) {
        bad++;
        continue;
      }
      try {
        if (fs.existsSync(file)) {
          fs.unlinkSync(file);
          recordSummaryCache.delete(id);
          deleted++;
        } else {
          missing++;
        }
      } catch {
        bad++;
      }
    }
    refreshRecordIndex();
    log(`🗑 删除记录：成功 ${deleted}，不存在 ${missing}，非法 ${bad}`);
    return sendJson(res, 200, { ok: true, deleted, missing, bad });
  }

  // ---- 手机访问地址 / 二维码 ----
  if (p === '/api/lan' && req.method === 'GET') {
    const url = lanUrl();
    return sendJson(res, 200, {
      ok: true,
      url,
      apkUrl: url ? url + 'FuyaoHotLocal.apk' : '',
      apkPublic: shareApk(),
      webUrl: shareUrl(),
      altUrls: allLanIps().map((ip) => `http://${ip}:${actualPort}/`),
      hasQr: !!url && fs.existsSync(path.join(PUBLIC_DIR, 'qr.png')),
      hasApkQr: !!url && fs.existsSync(path.join(PUBLIC_DIR, 'qr-apk.png')),
      host: cfg.host,
      name: os.hostname(),
      discoveryPort: DISCOVERY_PORT,
      discovery: !!discoverySock,
    });
  }

  // ---- 手机端发现：超轻量探测（不读盘、不查询，专供局域网扫描/自动发现）----
  if (p === '/api/ping' && req.method === 'GET') {
    return sendJson(res, 200, {
      ok: true, app: 'fuyao247', name: os.hostname(),
      port: actualPort, ips: allLanIps(), version: VERSION,
    });
  }

  // ---- 重启自身（只允许本机调用）：双击脚本要 UAC，本机看板就不用了 ----
  if (p === '/api/restart' && req.method === 'POST') {
    const ra = String(req.socket.remoteAddress || '').replace('::ffff:', '');
    if (ra !== '127.0.0.1' && ra !== '::1') {
      return sendJson(res, 403, { ok: false, error: '只允许本机重启' });
    }
    sendJson(res, 200, { ok: true, restarting: true });
    /* 自己退出的同时派生一个新进程：早期版本只退出、指望 supervisor 拉起，但守护任务
       被禁用后（治理旧服务时做的），点一下「重启服务」服务就永久消失。
       新进程带 FUYAO_RESTART_DELAY，先等旧进程放掉端口再做单实例探测。 */
    setTimeout(() => {
      log('收到重启请求，派生新进程后退出');
      try {
        const { spawn } = require('child_process');
        const env = Object.assign({}, process.env, { FUYAO_RESTART_DELAY: '2500' });
        const child = spawn(process.execPath, [__filename], {
          cwd: __dirname, detached: true, stdio: 'ignore', windowsHide: true, env,
        });
        child.unref();
        log('已派生新进程 pid=' + child.pid);
      } catch (e) {
        log('派生新进程失败: ' + e.message);
      }
      try { server.close(() => process.exit(0)); } catch (_) {}
      setTimeout(() => process.exit(0), 1500);
    }, 500);
    return;
  }

  // ---- USB 连接：状态（有没有 adb / 有没有 USB 网络共享）----
  if (p === '/api/usb' && req.method === 'GET') {
    const adb = adbPath();
    let devices = [];
    let reverse = [];
    let adbError = '';
    if (adb) {
      const d = await runAdbAsync(adb, ['devices']);
      devices = parseAdbDevices(d.out);
      if (!d.ok) adbError = d.out.slice(-400);
      reverse = (await runAdbAsync(adb, ['reverse', '--list'])).out
        .split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    }
    /* USB 网络共享（RNDIS）常见网段 192.168.42.x：手机当网关，电脑是其中一台 */
    const tethered = allLanIps().filter((ip) => /^192\.168\.42\./.test(ip));
    const phone = await detectUsbPhoneAsync();
    return sendJson(res, 200, {
      ok: true, adb: !!adb, adbPath: adb, devices, reverse, adbError,
      tethered, port: actualPort,
      phone,
      url: tethered.length ? `http://${tethered[0]}:${actualPort}/` : '',
      direct: !!(adb && devices.length),
      hint: adb
        ? (devices.length ? 'USB 直连已就绪：手机 App 菜单点「USB 同步」即可' : '手机已插线，等 USB 调试授权后自动直连')
        : '没装 adb，可用手机「USB 网络共享」连（不需要 adb）',
    });
  }

  // ---- USB 连接：一键 adb reverse（手机用 127.0.0.1:8790 直连本机）----
  if (p === '/api/usb/reverse' && req.method === 'POST') {
    const adb = adbPath();
    if (!adb) {
      return sendJson(res, 200, {
        ok: false, error: '没找到 adb。改用手机「USB 网络共享」即可，不需要 adb。',
      });
    }
    const devices = parseAdbDevices(runAdb(adb, ['devices']).out);
    if (!devices.length) {
      return sendJson(res, 200, {
        ok: false, error: 'adb 没看到手机：请在手机上开「开发者选项 → USB 调试」，插线后点「允许」',
      });
    }
    const results = [];
    for (const serial of devices) {
      const r = runAdb(adb, ['-s', serial, 'reverse', `tcp:${actualPort}`, `tcp:${actualPort}`]);
      results.push({ serial, ok: r.ok, output: String(r.out || '').trim().slice(-300) });
    }
    log(`🔌 USB 转发：${results.filter((r) => r.ok).length}/${results.length} 台设备已建立 tcp:${actualPort}`);
    return sendJson(res, 200, { ok: results.every((r) => r.ok), results, port: actualPort });
  }

  // ---- 手机端同步：列 id ----
  if (p === '/api/sync/ids' && req.method === 'GET') {
    const ids = listRecordIds();
    return sendJson(res, 200, { ok: true, total: ids.length, ids });
  }

  // ---- 手机端同步：把手机上的记录推过来（只补缺失，不覆盖）----
  if (p === '/api/sync' && req.method === 'POST') {
    if (!sameOriginOk(req)) return sendJson(res, 403, { ok: false, error: '非法来源' });
    let body;
    try {
      body = await readBody(req, 24 * 1024 * 1024);
    } catch (e) {
      return sendJson(res, 400, { ok: false, error: e.message });
    }
    const list = Array.isArray(body.records) ? body.records : [];
    let added = 0;
    let skipped = 0;
    let bad = 0;
    for (const rec of list) {
      const id = rec && rec.id;
      const file = id ? recordFilePath(id) : null;
      if (!file) {
        bad++;
        continue;
      }
      if (fs.existsSync(file)) {
        skipped++;
        continue;
      }
      try {
        const clean = {
          id,
          sheetName: rec.sheetName || id,
          capturedAt: rec.capturedAt || '',
          capturedAtIso: rec.capturedAtIso || '',
          reason: rec.reason || 'sync',
          count: Array.isArray(rec.rows) ? rec.rows.length : 0,
          rows: Array.isArray(rec.rows) ? rec.rows : [],
        };
        const tmp = file + '.tmp';
        fs.writeFileSync(tmp, JSON.stringify(clean), 'utf8');
        fs.renameSync(tmp, file);
        added++;
      } catch {
        bad++;
      }
    }
    refreshRecordIndex();
    log(`🔄 同步导入：新增 ${added}，已存在 ${skipped}，失败 ${bad}（本次收到 ${list.length} 条）`);
    return sendJson(res, 200, { ok: true, received: list.length, added, skipped, bad });
  }

  // ---- 云端公开数据源同步：只补齐本机没有的记录 ----
  if (p === '/api/cloud/sync' && req.method === 'POST') {
    if (!sameOriginOk(req)) return sendJson(res, 403, { ok: false, error: '非法来源' });
    if (cloudImportRunning) return sendJson(res, 200, { ok: true, busy: true, message: '云端同步正在进行，请稍后再点' });
    cloudImportRunning = true;
    try {
      const out = await cloudImport();
      try { out.limit = await limitCloudImport(); } catch (e) { out.limit = { ok: false, error: e.message }; }
      return sendJson(res, 200, out);
    } catch (e) {
      return sendJson(res, 200, { ok: false, error: e.message });
    } finally {
      cloudImportRunning = false;
    }
  }


  if (p === '/api/cloud/limit-sync' && req.method === 'POST') {
    if (!sameOriginOk(req)) return sendJson(res, 403, { ok: false, error: '非法来源' });
    if (limitCloudImportRunning) return sendJson(res, 200, { ok: true, busy: true, message: '连板云端同步进行中' });
    try {
      return sendJson(res, 200, await limitCloudImport());
    } catch (e) {
      return sendJson(res, 200, { ok: false, error: e.message });
    }
  }

  if (p === '/api/hot-history' && req.method === 'GET') {
    const date = String(url.searchParams.get('date') || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date + 'T00:00:00'))) {
      return sendJson(res, 200, { ok: false, error: '日期格式应为 YYYY-MM-DD' });
    }
    try {
      const data = await getHotHistory(date);
      return sendJson(res, 200, Object.assign({ ok: true }, data));
    } catch (e) {
      return sendJson(res, 200, { ok: false, error: e.message || '历史热榜查询失败' });
    }
  }

  if (p === '/api/trend' && req.method === 'GET') {
    const limit = Math.min(Math.max(parseInt(url.searchParams.get('limit') || '24', 10) || 24, 2), 600);
    const top = Math.min(Math.max(parseInt(url.searchParams.get('top') || '20', 10) || 20, 5), 100);
    // 时间区间筛选：from/to 为毫秒时间戳（前端 datetime-local 已是本地时间）。
    // 不传时沿用「最近 limit 档」；传入时按记录 id 里的时间（本地时区）筛选。
    const fromRaw = url.searchParams.get('from');
    const toRaw = url.searchParams.get('to');
    const from = fromRaw != null && fromRaw !== '' ? Number(fromRaw) : NaN;
    const to = toRaw != null && toRaw !== '' ? Number(toRaw) : NaN;
    const hasRange = Number.isFinite(from) && Number.isFinite(to) && to > from;
    const recTime = (id) => {
      const m = /^(\d{4})-(\d{2})-(\d{2})_(\d{2})-(\d{2})/.exec(String(id));
      return m ? Date.parse(m[1] + '-' + m[2] + '-' + m[3] + 'T' + m[4] + ':' + m[5] + ':00') : NaN;
    };
    let ids = listRecordIds();
    if (hasRange) {
      ids = ids.filter((id) => { const t = recTime(id); return Number.isFinite(t) && t >= from && t <= to; });
      if (ids.length > 600) ids = ids.slice(-600); // 防御性上限，避免一次返回过多
    } else {
      ids = ids.slice(-limit);
    }
    const times = [];
    const map = new Map();
    ids.forEach((id, idx) => {
      const rec = readRecord(id);
      times.push({ id, at: (rec && rec.capturedAt) || id, count: (rec && rec.count) || 0 });
      for (const row of (rec && rec.rows) || []) {
        const rank = Number(row.rank);
        if (!Number.isFinite(rank) || rank > top) continue;
        let s = map.get(row.ticker);
        if (!s) {
          s = {
            ticker: row.ticker,
            name: row.name,
            ranks: new Array(ids.length).fill(null),
            chg: new Array(ids.length).fill(null),
          };
          map.set(row.ticker, s);
        }
        s.name = row.name || s.name;
        s.ranks[idx] = rank;
        s.chg[idx] = row.changePct != null ? Number(row.changePct) : null;
      }
    });
    return sendJson(res, 200, {
      ok: true, limit, top, times, series: [...map.values()],
      range: hasRange ? { from, to, count: ids.length } : null,
    });
  }

  if (p === '/api/key' && req.method === 'POST') {
    if (!sameOriginOk(req)) return sendJson(res, 403, { ok: false, error: '非法来源' });
    const body = await readBody(req);
    const key = String(body.key || '').trim();
    if (!key) return sendJson(res, 400, { ok: false, error: 'Key 不能为空' });
    if (key.length < 10) return sendJson(res, 400, { ok: false, error: 'Key 格式看起来不对' });
    if (cfg.apiKey && key === cfg.apiKey) {
      return sendJson(res, 200, { ok: true, keyHint: keyHint(key), unchanged: true });
    }
    try {
      const data = await apiGet(API_HOT, { period: 'hour', limit: '1' }, key);
      if (!data || !Array.isArray(data.item)) throw new Error('校验返回结构异常');
    } catch (e) {
      const msg = typeof e.message === 'string' ? e.message : String(e);
      const safe = key && msg.includes(key) ? msg.split(key).join('***') : msg;
      return sendJson(res, 200, { ok: false, error: 'Key 校验失败：' + safe });
    }
    saveConfig({ apiKey: key });
    log(`🔐 API Key 已更新（${keyHint(key)}），开始 24h 自动记录`);
    nextCaptureAt = computeNextCaptureAt();
    tick().catch(() => {});
    return sendJson(res, 200, { ok: true, keyHint: keyHint(key) });
  }

  if (p === '/api/key' && req.method === 'DELETE') {
    if (!sameOriginOk(req)) return sendJson(res, 403, { ok: false, error: '非法来源' });
    saveConfig({ apiKey: '' });
    log('🔓 API Key 已清除，自动记录暂停');
    return sendJson(res, 200, { ok: true });
  }

  // 运行偏好（目前只有「自动补抓」）
  // 保留天数统一设置：备份天数 / 分时交易日都允许用户自定义，无上限
  if (p === '/api/retention' && req.method === 'GET') {
    return sendJson(res, 200, {
      ok: true,
      backupKeepDays: backupKeepDays(),
      minuteKeepDays: minuteKeepDays(),
      minuteArchiveAuto: cfg.minuteArchiveAuto !== false,
      backupCount: listBackups().length,
    });
  }
  if (p === '/api/retention' && req.method === 'POST') {
    if (!sameOriginOk(req)) return sendJson(res, 403, { ok: false, error: '非法来源' });
    let body;
    try { body = await readBody(req, 16 * 1024); } catch (e) { return sendJson(res, 400, { ok: false, error: '请求体读取失败' }); }
    const patch = {};
    if (body && body.backupKeepDays != null && body.backupKeepDays !== '') {
      const v = daysValue(body.backupKeepDays, 0);
      if (!v) return sendJson(res, 400, { ok: false, error: '备份天数必须是大于 0 的整数' });
      if (v !== backupKeepDays()) patch.backupKeepDays = v;
    }
    if (body && body.minuteKeepDays != null && body.minuteKeepDays !== '') {
      const v = daysValue(body.minuteKeepDays, 0);
      if (!v) return sendJson(res, 400, { ok: false, error: '分时保留天数必须是大于 0 的整数' });
      if (v !== minuteKeepDays()) patch.minuteKeepDays = v;
    }
    if (body && typeof body.minuteArchiveAuto === 'boolean' && body.minuteArchiveAuto !== (cfg.minuteArchiveAuto !== false)) {
      patch.minuteArchiveAuto = body.minuteArchiveAuto;
    }
    if (Object.keys(patch).length) {
      saveConfig(patch);
      log('⚙ 保留策略已更新：' + JSON.stringify(patch));
    }
    let pruned = 0;
    if (patch.backupKeepDays != null) {
      const before = listBackups().length;
      pruneBackups();
      pruned = Math.max(0, before - listBackups().length);
    }
    try { if (typeof invalidateStorageCache === 'function') invalidateStorageCache(); } catch (_) {}
    return sendJson(res, 200, {
      ok: true,
      backupKeepDays: backupKeepDays(),
      minuteKeepDays: minuteKeepDays(),
      minuteArchiveAuto: cfg.minuteArchiveAuto !== false,
      backupCount: listBackups().length,
      pruned,
    });
  }

  if (p === '/api/prefs' && req.method === 'POST') {
    if (!sameOriginOk(req)) return sendJson(res, 403, { ok: false, error: '非法来源' });
    const body = await readBody(req);
    const patch = {};
    if (typeof body.autoCatchUp === 'boolean') patch.autoCatchUp = body.autoCatchUp;
    if (typeof body.autoCapture === 'boolean') patch.autoCapture = body.autoCapture;
    if (!Object.keys(patch).length) return sendJson(res, 400, { ok: false, error: '没有可更新的设置' });
    saveConfig(patch);
    log(`⚙ 设置已更新：自动补抓${cfg.autoCatchUp ? '开启' : '关闭'} · 自动记录${cfg.autoCapture !== false ? '开启' : '暂停'}`);
    if (cfg.autoCatchUp) tick().catch(() => {});
    return sendJson(res, 200, { ok: true, autoCatchUp: !!cfg.autoCatchUp });
  }

  if (p === '/api/capture' && req.method === 'POST') {
    if (!sameOriginOk(req)) return sendJson(res, 403, { ok: false, error: '非法来源' });
    if (!cfg.apiKey) return sendJson(res, 400, { ok: false, error: '未配置 API Key' });
    lastAttemptAt = 0;
    const r = await runCapture('manual');
    return sendJson(res, 200, r);
  }

  if (p === '/api/market' && req.method === 'GET') {
    try {
      const m = await marketData.fetchMarket();
      return sendJson(res, 200, Object.assign({ ok: true }, m));
    } catch (e) {
      return sendJson(res, 200, { ok: false, error: e.message });
    }
  }

  if (p === '/api/limit' && req.method === 'GET') {
    const wantSeries = url.searchParams.get('series') !== '0';
    const limit = Math.min(parseInt(url.searchParams.get('limit') || '2000', 10) || 2000, 10000);
    if (!latestLimit) loadLatestLimit();
    return sendJson(res, 200, {
      ok: true,
      available: !!latestLimit,
      latest: latestLimit,
      error: lastLimitError,
      series: wantSeries ? limitSeries(limit) : [],
      snapshotCount: listLimitIds().length,
    });
  }

  if (p === '/api/limit/day' && req.method === 'GET') {
    /* 连板 + 概念精简表：优先传 id=<记录id>（按那一档时点选涨停池并核对涨跌幅）；
       兼容旧调用 ?date=YYYY-MM-DD（只按日期取最近收盘快照，不含盘中补漏）。 */
    const recId = String(url.searchParams.get('id') || '').trim();
    if (recId) {
      if (!/^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}$/.test(recId)) {
        return sendJson(res, 400, { ok: false, error: 'id 需为 YYYY-MM-DD_HH-MM' });
      }
      return sendJson(res, 200, await buildLimitDayForRecord(recId));
    }
    const day = (url.searchParams.get('date') || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) {
      return sendJson(res, 400, { ok: false, error: 'date 需为 YYYY-MM-DD' });
    }
    const ids = listLimitIds();
    let sid = '';
    for (let i = ids.length - 1; i >= 0; i--) {
      if (ids[i].slice(0, 10) <= day) { sid = ids[i]; break; }
    }
    if (day < dateKey(new Date()) && isTradingDayKey(day) && (!sid || sid.slice(0, 10) < day)) {
      const fb = await getLimitFallbackForDay(day);
      if (fb) {
        const fbMap = fb.map || {};
        return sendJson(res, 200, {
          ok: true, date: day, sid: fb.sid || '', from: day,
          tradeDate: fb.tradeDate || day.replace(/-/g, ''),
          count: Object.keys(fbMap).length, map: fbMap, source: 'ths-history',
        });
      }
      return sendJson(res, 200, { ok: true, date: day, sid: '', from: '', tradeDate: '', count: 0, map: {}, source: 'ths-history', fallbackError: true });
    }
    if (!sid) {
      return sendJson(res, 200, { ok: true, date: day, sid: '', from: '', tradeDate: '', count: 0, map: {} });
    }
    const snap = readLimit(sid);
    if (!snap) {
      return sendJson(res, 200, { ok: true, date: day, sid: '', from: '', tradeDate: '', count: 0, map: {} });
    }
    const map = limitSnapshotMap(snap);
    return sendJson(res, 200, {
      ok: true, date: day, sid,
      from: sid.slice(0, 10),
      tradeDate: snap.tradeDate || '',
      count: Object.keys(map).length,
      map,
    });
  }

  if (p === '/api/concepts' && req.method === 'GET') {
    // 批量查个股「所属概念」：/api/concepts?codes=000555,000001
    const codes = (url.searchParams.get('codes') || '').split(',').filter(Boolean);
    if (!codes.length) return sendJson(res, 400, { ok: false, error: 'codes 不能为空' });
    try {
      const map = await concepts.batchConcepts(codes);
      return sendJson(res, 200, { ok: true, map, count: Object.keys(map).length });
    } catch (e) {
      return sendJson(res, 500, { ok: false, error: String(e && e.message || e) });
    }
  }

  if (p === '/api/limit/snapshot' && req.method === 'GET') {
    // 历史回看：按 id 返回单条完整快照（含梯队/炸板/跌停/题材等），供前端切换展示
    const id = (url.searchParams.get('id') || '').trim();
    const snap = readLimit(id);
    if (!snap) return sendJson(res, 404, { ok: false, error: '快照不存在' });
    if (snap.sentiment && Array.isArray(snap.limitUp)) {
      const t = limitPool.themesOf(snap.limitUp);
      snap.sentiment.themes = t.themes;
      snap.sentiment.themeCovered = t.themeCovered;
    }
    return sendJson(res, 200, { ok: true, snapshot: snap });
  }

  if (p === '/api/limit/capture' && req.method === 'POST') {
    if (!sameOriginOk(req)) return sendJson(res, 403, { ok: false, error: '非法来源' });
    const body = await readBody(req).catch(() => ({}));
    // 仅在收盘窗口内且今日尚未保存时落盘；其他时间只预览，不保存
    const now = new Date();
    const day = dateKey(now);
    const canClose = isLimitCloseWindow(now) && !limitClosedDays.has(day);
    if (canClose) {
      const r = await captureLimit('close');
      if (r.ok && r.id) { limitClosedDays.add(day); limitPreviewCache = null; }
      return sendJson(res, 200, r);
    }
    // 页面自动预览（reason=preview）走 3 分钟缓存；手动「刷新」（force 或无 body）强制实时抓取
    if (body && body.reason === 'preview' && !body.force) {
      return sendJson(res, 200, await captureLimitPreview());
    }
    const r = await captureLimit('preview');
    if (r && r.ok) limitPreviewCache = { at: Date.now(), result: r };
    return sendJson(res, 200, r);
  }

  if (p === '/api/limit/clean' && req.method === 'POST') {
    if (!sameOriginOk(req)) return sendJson(res, 403, { ok: false, error: '非法来源' });
    const removed = pruneOldLimits();
    return sendJson(res, 200, { ok: true, removed, keepDays: LIMIT_KEEP_DAYS });
  }

  // ---- 涨停池（分页/排序，供「连板」页）----
  //   字段名对齐前端惯例：continue_day_cnt=连板数、seal_amount=封单额（元）、
  //   reason 只用同花顺返回的原文，不做任何扩写
  if (p === '/api/a-share/special-data/limit-up-pool' && req.method === 'GET') {
    const dateQ = (url.searchParams.get('date') || '').replace(/\D/g, '');
    const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
    const pageSize = Math.min(200, Math.max(1, parseInt(url.searchParams.get('page_size') || '50', 10) || 50));
    const sortField = url.searchParams.get('sort_field') || 'continue_day_cnt';
    const sortDir = String(url.searchParams.get('sort_dir') || 'desc').toLowerCase() === 'asc' ? 1 : -1;

    const ids = listLimitIds();
    let snap = null;
    if (dateQ) {
      for (let i = ids.length - 1; i >= 0; i--) {
        const s = readLimit(ids[i]);
        if (s && String(s.tradeDate) === dateQ) { snap = s; break; }
      }
    } else {
      snap = latestLimit || loadLatestLimit();
    }

    const FIELD = {
      continue_day_cnt: 'streak', seal_amount: 'sealFund', change_pct: 'changePct',
      first_seal_time: 'firstSealAt', amount: 'amount', turnover: 'turnover',
      float_cap: 'floatCap', break_count: 'breakCount',
    };
    const key = FIELD[sortField] || 'streak';
    const dir = sortDir === 1 ? 1 : -1;          /* desc → -1：数值大的在前 */
    const list = ((snap && snap.limitUp) || []).slice();
    list.sort((a, b) => {
      const x = a[key], y = b[key];
      if (typeof x === 'number' && typeof y === 'number') return (x - y) * dir;
      return String(x == null ? '' : x).localeCompare(String(y == null ? '' : y)) * dir;
    });
    const total = list.length;
    const start = (page - 1) * pageSize;
    const items = list.slice(start, start + pageSize).map((s) => ({
      code: s.code,
      market: s.market,
      name: s.name,
      continue_day_cnt: s.streak || 1,
      stat_days: s.statDays || null,
      stat_boards: s.statBoards || null,
      price: s.price,
      change_pct: s.changePct,
      /* 用户侧字段名：limit_up_reason / limit_up_time / seal_money
         注意 max_seal_money 接口只给收盘封单额，与 seal_money 同值，
         盘中封单峰值本机未采样，故「封单留存」不可计算，页面必须注明 */
      limit_up_reason: s.reason || '',
      limit_up_time: s.firstSealAt || '',
      last_seal_time: s.lastSealAt || '',
      seal_money: s.sealFund,
      max_seal_money: s.sealFund,
      seal_ratio: s.sealRatio,
      board_type: s.boardType || '',
      break_count: s.breakCount,
      turnover: s.turnover,
      amount: s.amount,
      float_cap: s.floatCap,
      industry: s.industry || '',
      /* 兼容旧字段 */
      reason: s.reason || '',
      seal_amount: s.sealFund,
      first_seal_time: s.firstSealAt || '',
    }));
    return sendJson(res, 200, {
      ok: true,
      trade_date: snap ? snap.tradeDate : dateQ || null,
      captured_at: snap ? snap.capturedAt : null,
      is_trading_day: !!snap,
      empty_reason: snap ? '' : (dateQ ? '该交易日无快照（非交易日或未采集）' : '暂无快照'),
      pagination: {
        page,
        page_size: pageSize,
        total,
        total_pages: Math.max(1, Math.ceil(total / pageSize)),
      },
      page,
      page_size: pageSize,
      total,
      total_pages: Math.max(1, Math.ceil(total / pageSize)),
      sort_field: sortField,
      sort_dir: sortDir === 1 ? 'asc' : 'desc',
      items,
      source: snap ? snap.source : null,
    });
  }

  // ---- 连板天梯（接口固定返回近 30 个交易日）----
  if (p === '/api/a-share/special-data/limit-up-ladder' && req.method === 'GET') {
    const ids = listLimitIds();
    const byDate = new Map();               /* 升序遍历，同日多条取最后一条（收盘那条） */
    for (const id of ids) {
      const d = id.slice(0, 10).replace(/-/g, '');
      if (d.length === 8) byDate.set(d, id);
    }
    const dates = [...byDate.keys()].sort().slice(-30);
    const days = [];
    for (const d of dates) {
      const s = readLimit(byDate.get(d));
      if (!s) continue;
      const counts = {};
      const members = {};                    /* 板位 → [{code,name}]，供页面算晋级率 */
      let maxStreak = 0;
      for (const it of s.limitUp || []) {
        const k = Math.max(1, it.streak || 1);
        counts[k] = (counts[k] || 0) + 1;
        if (!members[k]) members[k] = [];
        members[k].push({ code: it.code, name: it.name, seal: it.sealFund || 0, t: it.firstSealAt || '' });
        if (k > maxStreak) maxStreak = k;
      }
      days.push({
        date: d,
        total: (s.limitUp || []).length,
        broken: (s.broken || []).length,
        down: (s.down || []).length,
        max_streak: maxStreak,
        counts,
        members,
      });
    }
    return sendJson(res, 200, {
      ok: true,
      days,
      count: days.length,
      range: days.length ? [days[0].date, days[days.length - 1].date] : [],
      note: '按本机已采集的收盘快照聚合，最多 30 个交易日；缺采样的自然日不出现',
      source: 'eastmoney+ths',
    });
  }

  // ---- 交易日历：近 N 个交易日（以沪深300 的真实日K为准）----
  if (p === '/api/a-share/calendar/trading-days' && req.method === 'GET') {
    const nRaw = parseInt(url.searchParams.get('days') || '250', 10);
    const n = Number.isFinite(nRaw) ? Math.max(1, Math.min(400, nRaw)) : 250;
    try {
      const port = cfg.port || process.env.PORT || 8790;
      const r = await fetch('http://127.0.0.1:' + port + '/api/kline?code=000300.SH&days=' + n, {
        signal: AbortSignal.timeout(20000),
      }).then((x) => x.json());
      if (!r || !r.ok) return sendJson(res, 200, { ok: false, error: (r && r.error) || '交易日历取数失败' });
      const pad2 = (v) => String(v).padStart(2, '0');
      const days = (r.items || []).map((it) => {
        const d = new Date(it.t);
        return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
      });
      return sendJson(res, 200, {
        ok: true,
        days,
        count: days.length,
        range: days.length ? [days[0], days[days.length - 1]] : [],
        endpoint: '/api/a-share/calendar/trading-days',
        derived_from: '/api/kline?code=000300.SH（沪深300 前复权日K的日期序列，沪深两市的共同交易日）',
        source: 'ths/eastmoney/sina',
      });
    } catch (e) {
      return sendJson(res, 200, { ok: false, error: String((e && e.message) || e) });
    }
  }

  // ---- 龙虎榜：全部榜 / 机构榜 / 游资榜（默认只纳入 1 日榜，避开 3 日榜重复）----
  if (p === '/api/a-share/special-data/dragon-tiger' && req.method === 'GET') {
    const dateRaw = (url.searchParams.get('date') || '').replace(/\D/g, '').slice(0, 8);
    const type = (url.searchParams.get('type') || 'all').toLowerCase();
    const rangeDays = (url.searchParams.get('range_days') || '1') === '3' ? 3 : 1;
    const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
    const pageSize = Math.min(500, Math.max(1, parseInt(url.searchParams.get('page_size') || '200', 10) || 200));
    if (dateRaw.length !== 8) return sendJson(res, 200, { ok: false, error: 'date 需要 YYYYMMDD' });
    const ymd = dateRaw.slice(0, 4) + '-' + dateRaw.slice(4, 6) + '-' + dateRaw.slice(6, 8);

    const filter = encodeURIComponent("(TRADE_DATE='" + ymd + "')");
    const emUrl = 'https://datacenter-web.eastmoney.com/api/data/v1/get?sortColumns=SECURITY_CODE&sortTypes=1' +
      '&pageSize=500&pageNumber=1&reportName=RPT_DAILYBILLBOARD_DETAILSNEW&columns=ALL&source=WEB&client=WEB&filter=' + filter;

    let rows = [];
    let emOk = false;
    try {
      const j = await fetch(emUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://data.eastmoney.com/' },
        signal: AbortSignal.timeout(15000),
      }).then((x) => x.json());
      rows = (j && j.result && j.result.data) || [];
      emOk = true;
    } catch (e) {
      return sendJson(res, 200, { ok: false, error: '龙虎榜取数失败：' + String((e && e.message) || e) });
    }

    const isRange3 = (s) => /连续三个交易日|连续3个交易日/.test(String(s || ''));
    const isInst = (s) => /机构/.test(String(s || ''));

    /* 同一股票同一天可能因多个上榜原因出现多行，净额相同 → 按代码去重，避免概念被重复累加 */
    const byCode = new Map();
    for (const d of rows) {
      const code = String(d.SECURITY_CODE || '');
      if (!code) continue;
      const prev = byCode.get(code);
      if (!prev) byCode.set(code, d);
    }
    let list = [...byCode.values()];

    list = list.filter((d) => {
      const three = isRange3(d.EXPLANATION);
      if (rangeDays === 1 ? three : !three) return false;
      if (type === 'institution') return isInst(d.EXPLAIN);
      if (type === 'hotmoney') return !isInst(d.EXPLAIN);
      return true;
    });

    const total = list.length;
    const items = list.slice((page - 1) * pageSize, page * pageSize).map((d) => ({
      code: d.SECURITY_CODE,
      name: d.SECURITY_NAME_ABBR,
      change_pct: d.CHANGE_RATE,
      close: d.CLOSE_PRICE,
      net_amt: d.BILLBOARD_NET_AMT,
      buy_amt: d.BILLBOARD_BUY_AMT,
      sell_amt: d.BILLBOARD_SELL_AMT,
      amount: d.ACCUM_AMOUNT,
      amount_ratio: d.DEAL_AMOUNT_RATIO,
      turnover: d.TURNOVERRATE,
      market: d.TRADE_MARKET,
      explanation: d.EXPLANATION,
      explain: d.EXPLAIN,
      range_days: isRange3(d.EXPLANATION) ? 3 : 1,
      is_inst: isInst(d.EXPLAIN),
      d1: d.D1_CLOSE_ADJCHRATE,
      d5: d.D5_CLOSE_ADJCHRATE,
    }));

    return sendJson(res, 200, {
      ok: true,
      trade_date: dateRaw,
      is_trading_day: emOk && rows.length > 0,
      empty_reason: rows.length ? '' : '该日无龙虎榜数据（非交易日或未披露）',
      filter: { type, range_days: rangeDays },
      pagination: { page, page_size: pageSize, total, total_pages: Math.max(1, Math.ceil(total / pageSize)) },
      items,
      source: 'eastmoney:RPT_DAILYBILLBOARD_DETAILSNEW',
      note: '净额=龙虎榜买入额−卖出额；同一股票多个上榜原因已按代码去重；概念归属需另查 /api/concepts',
    });
  }

  // ---- 同花顺行业数据（真实取数，Key 只在服务端读环境变量）----
  if (p.startsWith('/api/ifind/') && req.method === 'GET') {
    const token = process.env.IFIND_ACCESS_TOKEN || process.env.THS_ACCESS_TOKEN || '';
    if (!token) {
      return sendJson(res, 200, {
        ok: false, mode: 'unconfigured', reason: 'NO_API_KEY',
        error: '服务端未配置 IFIND_ACCESS_TOKEN 环境变量，真实模式不可用',
        endpoint: p,
      });
    }
    const SUB = {
      '/api/ifind/sector/catalog': { path: '/basic_data_service', body: { codes: '881101.SI', indipara: [{ indicator: 'ths_index_name', indiparams: [''] }] } },
    };
    try {
      if (p === '/api/ifind/sector/catalog') {
        const code = (url.searchParams.get('code') || '881101.SI').trim();
        const r = await fetch('https://quantapi.51ifind.com/api/v1/basic_data_service', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', access_token: token },
          body: JSON.stringify({ codes: code, indipara: [{ indicator: 'ths_index_name', indiparams: [''] }, { indicator: 'ths_index_code', indiparams: [''] }] }),
          signal: AbortSignal.timeout(20000),
        });
        return sendJson(res, 200, { ok: true, mode: 'live', endpoint: '/api/v1/basic_data_service', data: await r.json() });
      }
      if (p === '/api/ifind/sector/kline') {
        const code = (url.searchParams.get('code') || '').trim();
        const start = (url.searchParams.get('start') || '').trim();
        const end = (url.searchParams.get('end') || '').trim();
        if (!code) return sendJson(res, 400, { ok: false, error: 'code 不能为空' });
        const r = await fetch('https://quantapi.51ifind.com/api/v1/history_quotes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', access_token: token },
          body: JSON.stringify({ codes: code, startdate: start, enddate: end, indicators: 'open,high,low,close,volume,amount' }),
          signal: AbortSignal.timeout(25000),
        });
        return sendJson(res, 200, { ok: true, mode: 'live', endpoint: '/api/v1/history_quotes', data: await r.json() });
      }
      if (p === '/api/ifind/sector/constituents') {
        const code = (url.searchParams.get('code') || '').trim();
        if (!code) return sendJson(res, 400, { ok: false, error: 'code 不能为空' });
        const r = await fetch('https://quantapi.51ifind.com/api/v1/data_pool', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', access_token: token },
          body: JSON.stringify({ reportname: 'p03291', functionpara: {}, outputpara: 'p03291_f001:Y,p03291_f002:Y', pagepara: { page: 1, pagesize: 200 } }),
          signal: AbortSignal.timeout(25000),
        });
        return sendJson(res, 200, { ok: true, mode: 'live', endpoint: '/api/v1/data_pool', data: await r.json() });
      }
      return sendJson(res, 404, { ok: false, error: '未知的同花顺接口: ' + p });
    } catch (e) {
      return sendJson(res, 200, {
        ok: false, mode: 'live-error', reason: 'UPSTREAM_ERROR',
        error: String((e && e.message) || e), endpoint: p,
      });
    }
  }

  if (p === '/api/records/range' && req.method === 'GET') {
    // 高频/排名页一次取回区间内全部档位的精简名次行，避免逐档请求 100+ 次 /api/records/:id
    const MAX_RANGE = 600;
    const fromRaw = url.searchParams.get('from');
    const toRaw = url.searchParams.get('to');
    const hasFrom = fromRaw != null && fromRaw !== '' && Number.isFinite(Number(fromRaw));
    const hasTo = toRaw != null && toRaw !== '' && Number.isFinite(Number(toRaw));
    const from = hasFrom ? Number(fromRaw) : -Infinity;
    const to = hasTo ? Number(toRaw) : Infinity;
    const recTime = (id) => {
      const m = /^(\d{4})-(\d{2})-(\d{2})_(\d{2})-(\d{2})/.exec(String(id));
      return m ? Date.parse(m[1] + '-' + m[2] + '-' + m[3] + 'T' + m[4] + ':' + m[5] + ':00') : NaN;
    };
    const picked = [];
    for (const id of listRecordIds()) {
      const t = recTime(id);
      if (!Number.isFinite(t)) continue;
      if (hasFrom && t < from) continue;
      if (hasTo && t > to) continue;
      picked.push({ id, t });
    }
    picked.sort((a, b) => a.t - b.t);
    const truncated = picked.length > MAX_RANGE;
    const ids = (truncated ? picked.slice(-MAX_RANGE) : picked).map((x) => x.id);
    const times = [];
    const rows = [];
    for (const id of ids) {
      const rec = readRecord(id);
      if (!rec) continue;
      times.push({ id, at: rec.capturedAt || id, count: rec.count || 0 });
      const out = [];
      for (const row of (Array.isArray(rec.rows) ? rec.rows : [])) {
        if (!row || !row.ticker) continue;
        const rank = row.rank != null && row.rank !== '' && Number.isFinite(Number(row.rank)) ? Number(row.rank) : null;
        const emRank = row.emRank != null && row.emRank !== '' && Number.isFinite(Number(row.emRank)) ? Number(row.emRank) : null;
        if (rank == null && emRank == null) continue;
        const chg = row.changePct != null && row.changePct !== '' && Number.isFinite(Number(row.changePct)) ? Number(row.changePct) : null;
        out.push([String(row.ticker), row.name || '', rank, emRank, chg]);
      }
      rows.push(out);
    }
    return sendJsonMaybeGzip(req, res, 200, { ok: true, times, rows, truncated });
  }

  if (p === '/api/records' && req.method === 'GET') {
    const rawLimit = (url.searchParams.get('limit') || '60').trim();
    const wantAll = rawLimit === 'all' || rawLimit === '0';
    const limit = wantAll ? 5000 : Math.min(parseInt(rawLimit, 10) || 60, 500);
    const allIds = listRecordIds();
    const ids = allIds.slice(-limit).reverse();
    await ensureRecordSummaries(ids);
    const items = ids.map((id) => recordSummaryCache.get(id)).filter(Boolean);
    return sendJson(res, 200, { ok: true, total: allIds.length, items });
  }

  let m = p.match(/^\/api\/records\/([^/]+)$/);
  if (m && req.method === 'GET') {
    const rec = readRecord(decodeURIComponent(m[1]));
    if (!rec) return sendJson(res, 404, { ok: false, error: '记录不存在' });
    return sendJson(res, 200, { ok: true, record: rec });
  }

  m = p.match(/^\/api\/export\/([^/]+)\.xlsx$/);
  if (m && req.method === 'GET') {
    const rec = readRecord(decodeURIComponent(m[1]));
    if (!rec) return sendJson(res, 404, { ok: false, error: '记录不存在' });
    const buf = await buildExport([rec], 'single');
    const filename = `同花顺热榜_${rec.sheetName || rec.id}.xlsx`;
    res.writeHead(200, {
      'Content-Type': MIME['.xlsx'],
      'Content-Length': buf.length,
      'Content-Disposition': `attachment; filename="fuyao_${rec.id}.xlsx"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      'Cache-Control': 'no-store',
    });
    return res.end(buf);
  }

  if ((p === '/api/export.xlsx' || p === '/api/export') && req.method === 'GET') {
    const params = {
      days: url.searchParams.get('days'),
      from: url.searchParams.get('from'),
      to: url.searchParams.get('to'),
      limit: url.searchParams.get('limit'),
    };
    const records = loadRecords(params);
    if (!records.length) return sendJson(res, 404, { ok: false, error: '还没有任何记录，请先「立即抓取一次」' });
    const buf = await buildExport(records, 'all');
    const { span } = xlsxHeaders(records, 'all');
    const filename = `同花顺热榜汇总_${span}_${records.length}条.xlsx`;
    res.writeHead(200, {
      'Content-Type': MIME['.xlsx'],
      'Content-Length': buf.length,
      'Content-Disposition': `attachment; filename="fuyao_hot_${span}_${records.length}.xlsx"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      'Cache-Control': 'no-store',
    });
    log(`📥 导出 Excel：${records.length} 个工作表`);
    return res.end(buf);
  }

  if (p === '/api/ai-tools' && req.method === 'GET') {
    // AI 投研集成：调外部 Python 数据模块（a-stock-data 等），1 次请求 = 1 个子进程调用
    const action = (url.searchParams.get('action') || '').trim();
    const allowed = new Set(['capabilities', 'quote', 'kline', 'lhb', 'zt']);
    if (!allowed.has(action)) return sendJson(res, 200, { ok: false, error: '未知 action: ' + action });
    const code = (url.searchParams.get('code') || '').replace(/[^0-9a-zA-Z]/g, '').slice(0, 12);
    const days = Math.min(Math.max(parseInt(url.searchParams.get('days') || '60', 10) || 60, 5), 500);
    const script = AI_TOOLS_SCRIPT;
    const py = AI_PYTHON;
    const args = [script, action];
    if (action === 'quote' || action === 'kline') args.push(code || '000001');
    if (action === 'kline') args.push(String(days));
    try {
      const started = Date.now();
      const raw = execFileSync(py, args, {
        cwd: path.dirname(script),
        encoding: 'utf8',
        timeout: 25000,
        env: Object.assign({}, process.env, { PYTHONIOENCODING: 'utf-8' }),
        maxBuffer: 8 * 1024 * 1024,
      });
      const j = JSON.parse(raw.trim().split('\n').slice(-1)[0]);
      if (j && j.ok === false) return sendJson(res, 200, j);
      return sendJson(res, 200, { ok: true, ms: Date.now() - started, data: j });
    } catch (e) {
      const msg = (e.stderr && String(e.stderr).trim().split('\n').slice(-1)[0]) || e.message || String(e);
      log('AI 工具调用失败 ' + action + ': ' + msg);
      return sendJson(res, 200, { ok: false, error: msg.slice(0, 300) });
    }
  }

  // ---- 原子笔记：状态 / 保存复盘预案 ----
  if (p === '/api/notes/status' && req.method === 'GET') {
    try {
      const h = await notesHealth();
      const { token } = readNotesConf();
      const localCount = readLocalNotes().length;
      return sendJson(res, 200, {
        ok: h.ok,
        available: h.ok,
        configured: !!token,
        port: h.port,
        detail: h.detail,
        offline: !h.ok,
        localCount,
        mode: h.ok ? 'remote' : 'local',
      });
    } catch (e) {
      return sendJson(res, 200, {
        ok: false, available: false, offline: true, mode: 'local',
        localCount: readLocalNotes().length,
        error: e.message.slice(0, 300),
      });
    }
  }

  // ---- 原子笔记：列表 / 正文 / 文件夹 ----
  if (p === '/api/notes/list' && req.method === 'GET') {
    const folderRaw = url.searchParams.get('folder');
    const folderName = folderRaw === null ? '' : String(folderRaw).trim();
    const limit = Math.max(1, Math.min(100, parseInt(url.searchParams.get('limit') || '50', 10) || 50));
    const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
    const q = String(url.searchParams.get('q') || '').trim();
    try {
      const folder = folderName ? await findNotesFolder(folderName) : null;
      if (folderName && !folder) {
        return sendJson(res, 200, {
          ok: true, mode: 'remote', folder: null, notes: [],
          meta: { total: 0, page, pageSize: limit }, query: q,
        });
      }
      const qs = `limit=${limit}&page=${page}` + (folder ? `&folder=${encodeURIComponent(folder.id)}` : '');
      const r = q
        ? await notesApi(`/notes/search?query=${encodeURIComponent(q)}&${qs}`)
        : await notesApi(`/notes?${qs}`);
      const dec = (s) => String(s || '')
        .replace(/&(amp|lt|gt|quot|nbsp|ldquo|rdquo|mdash|hellip|middot|rsquo|lsquo|ldquo);/g,
          (m, k) => ({ amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', ldquo: '“', rdquo: '”', mdash: '—', hellip: '…', middot: '·', rsquo: '’', lsquo: '‘' }[k] || m))
        .replace(/&#(\d+);/g, (m, d) => String.fromCharCode(+d));
      const notes = dropDeleted((r.data || []).map((n) => ({
        id: n.id || '',
        title: dec(String(n.title || '').replace(/<[^>]*>/g, '')),
        folder: n.folder || (folder ? folder.id : ''),
        created: n.created || '',
        updated: n.updated || '',
        preview: dec(String(n.preview || n.summary || '').replace(/<[^>]*>/g, '')).slice(0, 120),
      })));
      // 列表接口不返回正文，标题为空时补一次读取，用正文首行当标题（最多 6 条，避免拖慢）
      const needBody = notes.filter((n) => !String(n.title || '').trim() && !String(n.preview || '').trim()).slice(0, 6);
      if (needBody.length) {
        await Promise.all(needBody.map(async (n) => {
          try {
            const one = await notesApi('/notes/' + encodeURIComponent(n.id), { timeout: 5000 });
            const txt = String((one && one.data && one.data.content) || '')
              .replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
            n.preview = dec(txt).slice(0, 90);
          } catch (_) {}
        }));
      }
      // 图片张数本地笔记库最准（HTTP 接口不返回资源列表），按 id 补上让列表也能显示「🖼 n」
      try {
        const imgCount = new Map(readNotesFromDb().notes.map((n) => [String(n.id), (n.imgs || []).length]));
        notes.forEach((n) => {
          const c = imgCount.get(String(n.id)) || 0;
          if (c) n.imgs = c;
        });
      } catch (_) {}
      // 服务在跑但一条都不给（常见于套件还没同步完）：直接读本机笔记库，别让页面空着
      if (!notes.length) {
        const dbList = notesFromDb(folderName, q);
        if (dbList && dbList.length) {
          log('原子笔记服务返回 0 条，改读本机笔记库：' + dbList.length + ' 条');
          return sendJson(res, 200, {
            ok: true,
            mode: 'db',
            offline: true,
            reason: '原子笔记服务未返回内容，已直读本机笔记库',
            folder: { id: 'db', name: folderName },
            notes: dbList.slice(0, limit),
            meta: { total: dbList.length, page: 1, pageSize: limit },
            query: q,
          });
        }
      }
      return sendJson(res, 200, {
        ok: true,
        mode: 'remote',
        folder: folder ? { id: folder.id, name: folder.name } : null,
        notes,
        meta: r.meta || { total: notes.length, page, pageSize: limit },
        query: q,
      });
    } catch (e) {
      // 服务不可用：先读办公套件本地笔记库，读不到再用本地手写笔记
      log('原子笔记不可用，改用本地笔记库：' + (e.message || e));
      const dbList = notesFromDb(folderName, q);
      if (dbList) {
        return sendJson(res, 200, {
          ok: true,
          mode: 'db',
          offline: true,
          reason: (e.message || String(e)).slice(0, 200),
          folder: { id: 'db', name: folderName },
          notes: dbList.slice(0, limit),
          meta: { total: dbList.length, page: 1, pageSize: limit },
          query: q,
        });
      }
      const notes = localNotesList(q);
      return sendJson(res, 200, {
        ok: true,
        mode: 'local',
        offline: true,
        reason: (e.message || String(e)).slice(0, 200),
        folder: { id: 'local', name: folderName },
        notes,
        meta: { total: notes.length, page: 1, pageSize: limit },
        query: q,
      });
    }
  }

  if (p === '/api/notes/read' && req.method === 'GET') {
    const id = String(url.searchParams.get('id') || '').trim();
    if (!id) return sendJson(res, 400, { ok: false, error: '缺少笔记 id' });
    if (isNoteDeleted(id)) return sendJson(res, 200, { ok: false, error: '这条笔记已删除' });
    if (id.startsWith('local-')) {
      const n = readLocalNotes().find((x) => x.id === id);
      if (!n) return sendJson(res, 200, { ok: false, error: '笔记不存在' });
      return sendJson(res, 200, { ok: true, mode: 'local', note: n });
    }
    try {
      const r = await notesApi(`/notes/${encodeURIComponent(id)}`);
      // 服务在线但返回空壳（常见于套件没同步完），转去直读笔记库
      if (r && r.data) {
        const note = Object.assign({}, r.data);
        const dbHit = readNotesFromDb().notes.find((n) => n.id === id);
        const dbImgs = (dbHit && dbHit.imgs) || [];
        const raw = String(note.content || '');
        if (/<vnote-image/i.test(raw)) {
          const h = hydrateRemoteNote(raw, dbImgs);
          const shown = h.imgs.filter(Boolean);
          note.content = shown.length ? expandNoteImages(h.html, h.imgs) : h.html;
          note.imgCount = shown.length;
        }
        return sendJson(res, 200, { ok: true, mode: 'remote', note });
      }
      throw new Error('原子笔记返回空内容');
    } catch (e) {
      // 直读本地笔记库
      const hit = readNotesFromDb().notes.find((n) => n.id === id);
      if (hit) {
        return sendJson(res, 200, {
          ok: true, mode: 'db',
          note: {
            id: hit.id, title: hit.title,
            content: expandNoteImages(hit.content, hit.imgs),
            created: hit.created, updated: hit.updated,
            imgCount: (hit.imgs || []).length,
          },
        });
      }
      log('原子笔记读取失败：' + (e.message || e));
      return sendJson(res, 200, { ok: false, offline: true, error: (e.message || String(e)).slice(0, 300) });
    }
  }

  // 单张原图（点开大图 / 另存为用）
  if (p === '/api/notes/image' && req.method === 'GET') {
    const id = String(url.searchParams.get('id') || '').trim();
    const idx = Math.max(0, parseInt(url.searchParams.get('i') || '0', 10) || 0);
    const hit = readNotesFromDb().notes.find((n) => n.id === id);
    const it = hit && hit.imgs && hit.imgs[idx];
    if (!it) return sendJson(res, 404, { ok: false, error: '图片不存在' });
    try {
      const buf = fs.readFileSync(it.file);
      const ext = String(path.extname(it.file) || '.jpg').replace('.', '').toLowerCase();
      res.writeHead(200, {
        'Content-Type': NOTE_IMG_MIME[ext] || 'image/jpeg',
        'Content-Length': buf.length,
        'Cache-Control': 'private, max-age=86400',
      });
      return res.end(buf);
    } catch (e) {
      return sendJson(res, 404, { ok: false, error: '图片读取失败' });
    }
  }

  if (p === '/api/notes/folders' && req.method === 'GET') {
    try {
      const r = await notesApi('/folders');
      return sendJson(res, 200, { ok: true, folders: r.data || [] });
    } catch (e) {
      return sendJson(res, 200, { ok: false, error: (e.message || String(e)).slice(0, 300) });
    }
  }

  // ---- 预案快照：让电脑端收盘自动复盘能拿到预案池 ----
  if (p === '/api/plan/snapshot' && req.method === 'POST') {
    try {
      const body = await readBody(req, 512 * 1024);
      const day = String(body.date || '').trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return sendJson(res, 400, { ok: false, error: 'date 格式应为 YYYY-MM-DD' });
      const plan = body.plan && typeof body.plan === 'object' ? body.plan : { date: day, stocks: {} };
      writePlanSnapshot(day, plan);
      return sendJson(res, 200, { ok: true, date: day, count: plan.stocks ? Object.keys(plan.stocks).length : 0 });
    } catch (e) {
      log('预案快照保存失败：' + (e.message || e));
      return sendJson(res, 200, { ok: false, error: (e.message || String(e)).slice(0, 300) });
    }
  }

  if (p === '/api/plan/snapshot' && req.method === 'GET') {
    const day = String(url.searchParams.get('date') || dateKey(new Date())).trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return sendJson(res, 400, { ok: false, error: 'date 格式应为 YYYY-MM-DD' });
    return sendJson(res, 200, { ok: true, date: day, plan: readPlanSnapshot(day) });
  }

  // 预览收盘自动复盘（不写笔记，方便检查内容）
  if (p === '/api/notes/auto-review/preview' && req.method === 'GET') {
    try {
      const day = String(url.searchParams.get('date') || dateKey(new Date())).trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return sendJson(res, 400, { ok: false, error: 'date 格式应为 YYYY-MM-DD' });
      const snap = readLimit(`${day}_15-05`) || latestLimit;
      const hot = latestTradeDayRecord(day);
      if (!snap || !hot) return sendJson(res, 200, { ok: false, error: '没有这一天的连板快照或热榜记录' });
      return sendJson(res, 200, {
        ok: true,
        title: `收盘复盘 ${day}`,
        html: buildAutoReviewHtml(day, snap, hot, readPlanSnapshot(day)),
      });
    } catch (e) {
      return sendJson(res, 200, { ok: false, error: (e.message || String(e)).slice(0, 300) });
    }
  }

  // 删除笔记：先请原子笔记删，删不掉也记进本地删除清单，PC 列表立刻不再出现
  if (p === '/api/notes/delete' && req.method === 'POST') {
    let body;
    try {
      body = await readBody(req, 64 * 1024);
    } catch (e) {
      return sendJson(res, 400, { ok: false, error: '请求体读取失败' });
    }
    const id = String((body && body.id) || '').trim();
    if (!id) return sendJson(res, 400, { ok: false, error: '缺少笔记 id' });
    markNoteDeleted(id);
    let mode = 'local';
    let detail = '';
    let softTitle = '';
    if (!/^local-/.test(id)) {
      /* 原子笔记第三方接口没有 DELETE / PATCH / trash（实测全部 404），
         只能把它改成「已删除」并追加说明，App 里仍可见但会明确标记。 */
      mode = 'soft';
      try {
        let oldTitle = '';
        try {
          const cur = await notesApi('/notes/' + encodeURIComponent(id));
          oldTitle = String((cur && cur.data && cur.data.title) || '');
        } catch (_) {}
        softTitle = '🗑 已删除 · ' + (oldTitle || '无标题');
        await notesApi('/notes/' + encodeURIComponent(id), {
          method: 'PUT',
          body: {
            title: softTitle.slice(0, 120),
            content: '<p>【已从聚焦删除】' + new Date().toISOString().slice(0, 16).replace('T', ' ') + '</p>',
          },
        });
      } catch (e1) {
        detail = String((e1 && e1.message) || e1 || '');
        mode = 'soft-failed';
      }
    }
    try {
      const list = readLocalNotes();
      const left = list.filter((n) => String(n.id) !== id);
      if (left.length !== list.length) writeLocalNotes(left);
    } catch (_) {}
    log('🗑 笔记已删除：' + id + '（' + mode + '）' + (detail ? ' ' + detail : ''));
    return sendJson(res, 200, { ok: true, mode, id, softTitle: softTitle || undefined, detail: detail || undefined });
  }

  /* 编辑保存：原子笔记的 PUT 只能追加正文、但可以改标题，
     所以远程笔记的「保存」= 改标题 + 在末尾追加一段带时间戳的修订块。 */
  if (p === '/api/notes/update' && req.method === 'POST') {
    let body;
    try {
      body = await readBody(req, 512 * 1024);
    } catch (e) {
      return sendJson(res, 400, { ok: false, error: '请求体读取失败' });
    }
    const id = String((body && body.id) || '').trim();
    if (!id) return sendJson(res, 400, { ok: false, error: '缺少笔记 id' });
    const title = String((body && body.title) || '').trim();
    const content = String((body && body.content) == null ? '' : body.content);
    if (/^local-/.test(id)) {
      const note = localNoteSave({ id, title, content });
      log('📝 本地笔记已更新：' + note.title);
      return sendJson(res, 200, { ok: true, mode: 'local', note });
    }
    try {
      const cur = await notesApi('/notes/' + encodeURIComponent(id));
      const oldTitle = String((cur && cur.data && cur.data.title) || '');
      const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
      const block = '<hr><p><b>修订 ' + stamp + '</b></p>' +
        (/<\/?[a-z][\s\S]*>/i.test(content) ? content : '<p style="white-space:pre-wrap">' +
          String(content).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])) + '</p>');
      const r = await notesApi('/notes/' + encodeURIComponent(id), {
        method: 'PUT',
        body: { title: (title || oldTitle).slice(0, 120), content: block },
      });
      log('📝 原子笔记已追加修订：' + (title || oldTitle));
      return sendJson(res, 200, { ok: true, mode: 'remote-append', appended: true, note: (r && r.data) || null });
    } catch (e) {
      return sendJson(res, 200, { ok: false, error: String((e && e.message) || e || '更新失败') });
    }
  }

  if (p === '/api/notes/save' && req.method === 'POST') {
    let body;
    try {
      body = await readBody(req, 512 * 1024);
    } catch (e) {
      return sendJson(res, 400, { ok: false, error: '请求体读取失败' });
    }
    try {
      const note = await createNotesNote(body.title, body.content, body.folder || '复盘预案');
      log(`📝 复盘预案已存入原子笔记：${note.title} (${note.id || '?'})`);
      return sendJson(res, 200, { ok: true, mode: 'remote', note });
    } catch (e) {
      log('原子笔记保存失败，改写本地笔记：' + (e.message || e));
      const note = localNoteSave({ title: body.title, content: body.content });
      return sendJson(res, 200, { ok: true, mode: 'local', offline: true, note });
    }
  }

  // 本地笔记写入：服务不可用时也能落盘
  if (p === '/api/notes/local/save' && req.method === 'POST') {
    try {
      const body = await readBody(req, 512 * 1024);
      const note = localNoteSave({
        id: body.id || '',
        title: body.title,
        content: body.content,
      });
      return sendJson(res, 200, { ok: true, mode: 'local', note });
    } catch (e) {
      return sendJson(res, 200, { ok: false, error: (e.message || String(e)).slice(0, 300) });
    }
  }

  if (p === '/api/health') return sendText(res, 200, 'ok');
  return sendJson(res, 404, { ok: false, error: '未知接口 ' + p });
}

let actualPort = cfg.port || DEFAULT_PORT;

// 外部（非本机）访问只记一笔，用来判断手机请求有没有真的到达电脑
const remoteSeen = new Map();
function noteRemote(req) {
  const ip = (req.socket && req.socket.remoteAddress) || '';
  if (!ip || ip === '::1' || ip === '127.0.0.1' || ip.endsWith('127.0.0.1')) return;
  const now = Date.now();
  if ((remoteSeen.get(ip) || 0) > now - 60000) return;
  remoteSeen.set(ip, now);
  log(`🌍 外部访问 ${ip} ${req.method} ${req.url}`);
}

const server = http.createServer((req, res) => {
  noteRemote(req);
  /* 跨域放行：手机浏览器、GitHub Pages 上的页面都要把 /api/* 打到电脑的 8790，
     这属于跨域请求。以前这里没有任何 CORS 头，浏览器直接拦掉，
     前端只看到 fetch 失败，表现就是「加载失败」「登录不进去」。 */
  try {
    res.setHeader('Access-Control-Allow-Origin', req.headers.origin || '*');
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
    res.setHeader('Access-Control-Max-Age', '86400');
  } catch (_) {}
  if (req.method === 'OPTIONS') {
    try { res.writeHead(204); res.end(); } catch (_) {}
    return;
  }
  let url;
  try {
    url = new URL(req.url, `http://${req.headers.host || '127.0.0.1'}`);
  } catch {
    return sendText(res, 400, 'Bad request');
  }
  const p = url.pathname;

  if (p.startsWith('/api/')) {
    handleApi(req, res, url).catch((e) => {
      log('接口异常: ' + e.message);
      try {
        sendJson(res, 500, { ok: false, error: e.message });
      } catch (_) {}
    });
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') return sendText(res, 405, 'Method not allowed');
  serveStatic(req, res, p);
});

function listen(port, triesLeft) {
  server.once('error', (err) => {
    if (err.code === 'EADDRINUSE' && triesLeft > 0) {
      log(`端口 ${port} 被占用，尝试 ${port + 1}`);
      server.removeAllListeners('error');
      listen(port + 1, triesLeft - 1);
    } else {
      log('启动失败：' + err.message);
      process.exit(1);
    }
  });
  server.listen(port, cfg.host || '127.0.0.1', () => {
    actualPort = port;
    // 带 FUYAO_PORT 的是临时调试实例：绝不写 port.txt / config.json，
    // 否则守护进程会把正式服务改到调试端口，8790 就再也起不来。
    const isTempInstance = !!process.env.FUYAO_PORT;
    if (!isTempInstance) {
      try {
        fs.writeFileSync(PORT_FILE, String(port), 'utf8');
      } catch (_) {}
      if (cfg.port !== port) saveConfig({ port });
    }
    log(`🌐 服务已启动：http://${cfg.host || '127.0.0.1'}:${port}/  （入口：/ 数据总览 · /history.html 历史热榜）`);
    startScheduler();
    refreshQr();
    if (!isTempInstance && (cfg.host || '127.0.0.1') === '0.0.0.0') startDiscovery();
    if (!isTempInstance) startUsbAutoReverse();
    // 空闲时预热记录摘要，首屏 /api/records 不再第一次现读几百个文件
    setTimeout(() => {
      try { ensureRecordSummaries(listRecordIds()).catch(() => {}); } catch (_) {}
    }, 1500);
  });
}

async function probeExisting() {
  // 显式指定端口（FUYAO_PORT）= 有意另起调试实例，跳过单实例探测
  if (process.env.FUYAO_PORT) return 0;
  let port = cfg.port || DEFAULT_PORT;
  try {
    const p = parseInt(fs.readFileSync(PORT_FILE, 'utf8').trim(), 10);
    if (p > 0) port = p;
  } catch (_) {}
  const candidates = [...new Set([port, cfg.port || DEFAULT_PORT])];
  for (const p of candidates) {
    try {
      const r = await fetch(`http://127.0.0.1:${p}/api/health`, { signal: AbortSignal.timeout(900) });
      if (r.ok && (await r.text()) === 'ok') return p;
    } catch (_) {}
  }
  return 0;
}

(async () => {
  // 重启派生出的新进程先等旧进程释放端口，否则单实例探测会把自己判成重复实例直接退出
  const rd = parseInt(process.env.FUYAO_RESTART_DELAY || '0', 10);
  if (rd > 0) await new Promise((r) => setTimeout(r, rd));
  const alive = await probeExisting();
  if (alive) {
    log(`检测到已有实例运行在 http://127.0.0.1:${alive}/，本进程退出（避免重复抓取）`);
    process.exit(0);
  }
  listen(cfg.port || DEFAULT_PORT, MAX_PORT_TRIES);
})();

process.on('uncaughtException', (e) => log('uncaughtException: ' + (e && e.stack ? e.stack : e)));
process.on('unhandledRejection', (e) => log('unhandledRejection: ' + (e && e.message ? e.message : e)));
process.on('SIGINT', () => {
  log('收到退出信号，关闭服务');
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1000);
});


