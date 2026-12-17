/**
 * 连板情绪 & 时点回看 · GitHub Actions 定时抓取
 * 零依赖：复用 lib/limit-pool.cjs（东方财富公开接口，无需 API Key）
 *
 * 云端落盘两类数据：
 *   1) data/limit-hourly/<记录id>.json.gz —— 每条热榜记录（data/records/<id>.json）同一时刻的
 *      完整连板快照：涨停池（连板数/原因/封单/首封/炸板次数/换手/流通市值/行业）、炸板池、跌停池、
 *      昨日涨停池数量、情绪分/阶段/天梯/晋级率/溢价/题材/行业分布。索引 data/limit-hourly-index.json。
 *      id 与热榜记录 id 完全一致，本地 App 可按时点精确回看（exact）。
 *   2) 交易日收盘窗口（15:00~16:00）额外写一份 data/limit/<日期>_15-05.json 与 data/limit-index.json，
 *      供情绪页历史曲线 / 连板天梯使用。
 *
 * 环境变量：
 *   TZ_OVERRIDE        可选，默认 Asia/Shanghai
 *   KEEP_DAYS          可选，收盘快照保留天数，默认 3650；<=0 永久保留
 *   HOURLY_KEEP_DAYS   可选，时点快照保留天数，默认 400；<=0 永久保留
 *   DRY_RUN            可选，=1 时只抓取、不写文件
 *   CAPTURE_NOW        可选，测试用固定当前时刻（ISO 字符串）
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
// 本脚本在 scripts/ 下，回退一级即仓库根（对比 store.mjs 在 scripts/lib/ 下需回退两级）
const ROOT = path.resolve(HERE, '..');
const DATA_DIR = path.join(ROOT, 'data');
const RECORDS_DIR = path.join(DATA_DIR, 'records');
const LIMIT_DIR = path.join(DATA_DIR, 'limit');
const HOURLY_DIR = path.join(DATA_DIR, 'limit-hourly');
const HOURLY_INDEX = path.join(DATA_DIR, 'limit-hourly-index.json');
const require = createRequire(import.meta.url);
const { fetchSnapshot } = require('./lib/limit-pool.cjs');

const TZ = process.env.TZ_OVERRIDE || 'Asia/Shanghai';
const DRY_RUN = process.env.DRY_RUN === '1';
const KEEP_DAYS = Number(process.env.KEEP_DAYS || 3650);
const HOURLY_KEEP_DAYS = Number(process.env.HOURLY_KEEP_DAYS || 400);
const pad = (n) => String(n).padStart(2, '0');
const RECORD_RE = /^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}$/;
const HOURLY_RE = /^\d{4}-\d{2}-\d{2}_\d{2}-\d{2}\.json\.gz$/;

function currentNow() {
  const raw = process.env.CAPTURE_NOW;
  if (raw) {
    const d = new Date(raw);
    if (Number.isFinite(d.getTime())) return d;
  }
  return new Date();
}

function nowParts(now = currentNow()) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  const p = Object.fromEntries(fmt.formatToParts(now).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hh: p.hour, mm: p.minute };
}

function parseRecordTime(id) {
  const m = String(id || '').match(/^(\d{4})-(\d{2})-(\d{2})_(\d{2})-(\d{2})$/);
  if (!m) return NaN;
  return Date.parse(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:00+08:00`);
}

function listIdsIn(dir, re, cut) {
  try {
    return fs.readdirSync(dir)
      .filter((f) => re.test(f))
      .map((f) => f.slice(0, -cut))
      .sort();
  } catch { return []; }
}
const listCloseIds = () => listIdsIn(LIMIT_DIR, /^(\d{4}-\d{2}-\d{2}_\d{2}-\d{2})\.json$/, 5);
const listHourlyIds = () => listIdsIn(HOURLY_DIR, /^(\d{4}-\d{2}-\d{2}_\d{2}-\d{2})\.json\.gz$/, 8);
const listRecordIds = () => listIdsIn(RECORDS_DIR, /^(\d{4}-\d{2}-\d{2}_\d{2}-\d{2})\.json$/, 5);

function atomicWrite(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, content);
  fs.renameSync(tmp, file);
}

/* ---------------- 时点连板快照（data/limit-hourly） ---------------- */

function latestRecentRecordId(now, t) {
  const ids = listRecordIds();
  if (!ids.length) return '';
  const id = ids[ids.length - 1];
  if (!RECORD_RE.test(id)) return '';
  if (id.slice(0, 10) !== t.date) return '';
  const delta = now.getTime() - parseRecordTime(id);
  // 只给刚抓下来的热榜记录配同时刻快照；capture.mjs 跳过或失败时不要拿旧记录反复补抓
  if (!Number.isFinite(delta) || delta < -5 * 60 * 1000 || delta > 90 * 60 * 1000) return '';
  return id;
}

function hourlyEntry(id, snap) {
  const m = snap.sentiment || {};
  return {
    id,
    capturedAt: snap.capturedAt || id.replace('_', ' '),
    tradeDate: snap.tradeDate || '',
    score: m.score ?? null,
    level: m.level || '',
    limitUp: Array.isArray(snap.limitUp) ? snap.limitUp.length : 0,
    broken: Array.isArray(snap.broken) ? snap.broken.length : 0,
    down: Array.isArray(snap.down) ? snap.down.length : 0,
    maxStreak: m.maxStreak ?? null,
  };
}

function readHourlyEntry(id) {
  try {
    const file = path.join(HOURLY_DIR, `${id}.json.gz`);
    const snap = JSON.parse(zlib.gunzipSync(fs.readFileSync(file)).toString('utf8'));
    return hourlyEntry(id, snap);
  } catch {
    return null;
  }
}

function pruneOldHourly(now) {
  if (!HOURLY_KEEP_DAYS || HOURLY_KEEP_DAYS <= 0) return 0;
  const cutoff = now.getTime() - HOURLY_KEEP_DAYS * 86400000;
  let removed = 0;
  for (const id of listHourlyIds()) {
    const ms = parseRecordTime(id);
    if (Number.isFinite(ms) && ms < cutoff) {
      try { fs.unlinkSync(path.join(HOURLY_DIR, `${id}.json.gz`)); removed++; } catch {}
    }
  }
  return removed;
}

/**
 * 维护 data/limit-hourly-index.json：
 * 正常情况下直接复用旧索引（只给新文件补条目 / 删掉被清理的条目），
 * 索引缺失时才扫描全部 .json.gz 重建。内容没变化不重写文件，避免每次 workflow 白提交。
 */
function updateHourlyIndex() {
  const ids = listHourlyIds();
  const idSet = new Set(ids);
  let old = null;
  try { old = JSON.parse(fs.readFileSync(HOURLY_INDEX, 'utf8')); } catch {}
  const map = new Map();
  if (old && Array.isArray(old.items)) {
    for (const it of old.items) {
      if (it && RECORD_RE.test(String(it.id || ''))) map.set(it.id, it);
    }
  }
  let changed = !old || !Array.isArray(old.items);
  for (const k of [...map.keys()]) {
    if (!idSet.has(k)) { map.delete(k); changed = true; }
  }
  for (const id of ids) {
    if (map.has(id)) continue;
    map.set(id, readHourlyEntry(id) || { id });
    changed = true;
  }
  const items = [...map.values()].sort((a, b) => String(b.id).localeCompare(String(a.id)));
  if (!changed && old && old.total === items.length) return { items, changed: false };
  const out = { updatedAt: new Date().toISOString(), total: items.length, items };
  if (!DRY_RUN) atomicWrite(HOURLY_INDEX, JSON.stringify(out));
  return { items, changed: true };
}

/* ---------------- 收盘快照（data/limit，情绪页历史曲线沿用） ---------------- */

function pruneOldClose() {
  if (!KEEP_DAYS || KEEP_DAYS <= 0) return 0;
  const cutoff = Date.now() - KEEP_DAYS * 86400000;
  let removed = 0;
  for (const id of listCloseIds()) {
    const d = Date.parse(`${id.slice(0, 10)}T00:00:00+08:00`);
    if (Number.isFinite(d) && d < cutoff) {
      try { fs.unlinkSync(path.join(LIMIT_DIR, `${id}.json`)); removed++; } catch {}
    }
  }
  return removed;
}

function rebuildCloseIndex() {
  const ids = listCloseIds().slice().reverse();
  const items = ids.map((id) => {
    let snap = null;
    try { snap = JSON.parse(fs.readFileSync(path.join(LIMIT_DIR, `${id}.json`), 'utf8')); } catch {}
    const m = (snap && snap.sentiment) || {};
    return { id, capturedAt: snap?.capturedAt || id, tradeDate: snap?.tradeDate || '', score: m.score ?? null, level: m.level || '' };
  });
  atomicWrite(path.join(DATA_DIR, 'limit-index.json'), JSON.stringify({
    updatedAt: new Date().toISOString(), total: items.length, items,
  }));
  return items;
}

/* ---------------- 主流程 ---------------- */

const now = currentNow();
const t = nowParts(now);
const mins = Number(t.hh) * 60 + Number(t.mm);
const CLOSE_START = 15 * 60;   // 15:00 起即可进入（含 15:00 触发的任务）
const CLOSE_END = 16 * 60;
let failed = false;
let snapPromise = null;
function getSnap() {
  if (!snapPromise) snapPromise = fetchSnapshot(now);
  return snapPromise;
}

try {
  /* 1) 时点连板快照：跟随最新热榜记录 id，一条记录对应一份完整快照 */
  const recordId = latestRecentRecordId(now, t);
  let hourlyAdded = false;
  if (!recordId) {
    console.log(`[skip] 当前 ${t.date} ${t.hh}:${t.mm} 近 90 分钟没有新的热榜记录，跳过时点连板快照`);
  } else {
    const hourlyFile = path.join(HOURLY_DIR, `${recordId}.json.gz`);
    if (fs.existsSync(hourlyFile)) {
      console.log(`[skip] 时点快照 ${recordId} 已存在，跳过（同小时去重）`);
    } else {
      try {
        const snap = await getSnap();
        const m = snap.sentiment || {};
        const hourlySnap = { ...snap, id: recordId, reason: 'hourly-record', recordId };
        if (DRY_RUN) {
          console.log(`[dry-run] 时点连板 ${recordId}：涨停=${(snap.limitUp || []).length} 炸板=${(snap.broken || []).length} 跌停=${(snap.down || []).length} 情绪=${m.score}`);
        } else {
          const gz = zlib.gzipSync(Buffer.from(JSON.stringify(hourlySnap), 'utf8'), { level: 6 });
          atomicWrite(hourlyFile, gz);
          hourlyAdded = true;
          console.log(`[ok] 时点连板 ${recordId}：涨停 ${(snap.limitUp || []).length} · 炸板 ${(snap.broken || []).length} · 跌停 ${(snap.down || []).length} · 最高 ${m.maxStreak || 0} 板 · 情绪 ${m.score || 0}(${m.level || '—'}) → data/limit-hourly/${recordId}.json.gz（${(gz.length / 1024).toFixed(1)} KB）`);
        }
      } catch (e) {
        failed = true;
        console.error(`[fail] 时点连板 ${recordId} 抓取失败：${e.message}`);
      }
    }
  }
  if (!DRY_RUN) {
    const removedHourly = pruneOldHourly(now);
    const idx = updateHourlyIndex();
    if (hourlyAdded || removedHourly || idx.changed) {
      console.log(`[ok] 时点索引 data/limit-hourly-index.json：共 ${idx.items.length} 条${removedHourly ? `，清理 ${removedHourly} 条超期` : ''}`);
    }
  }

  /* 2) 收盘快照：只在交易日收盘窗口 15:00~16:00 写入 <日期>_15-05，其它时间跳过 */
  if (mins >= CLOSE_START && mins < CLOSE_END) {
    const closeId = `${t.date}_15-05`;
    if (listCloseIds().includes(closeId)) {
      console.log(`[skip] 今日收盘快照 ${closeId} 已存在，跳过`);
    } else {
      try {
        const snap = await getSnap();
        const m = snap.sentiment || {};
        // 交易日判断：东财节假日回退到最近交易日（staleDays>0 / tradeDate≠今天）则非交易日，不保存
        const todayCompact = t.date.replace(/-/g, '');
        // staleDays 按毫秒差 round，当天 12 点后就会变 1，不能用来判断交易日；
        // 交易日只认快照 tradeDate 是否等于今天（节假日东财会回退到旧交易日，td 自然不等）。
        const tradeDay = String(snap.tradeDate || '').replace(/-/g, '') === todayCompact;
        if (!tradeDay) {
          console.log(`[skip] 今日非交易日（tradeDate=${snap.tradeDate}, staleDays=${snap.staleDays}），不保存收盘快照`);
        } else {
          const closeSnap = { ...snap, id: closeId, reason: 'close' };
          if (DRY_RUN) {
            console.log(`[dry-run] 收盘快照 ${closeId} 涨停=${m.limitUp} 炸板=${m.brokenCount} 情绪=${m.score}`);
          } else {
            atomicWrite(path.join(LIMIT_DIR, `${closeId}.json`), JSON.stringify(closeSnap));
            const items = rebuildCloseIndex();
            const removed = pruneOldClose();
            console.log(`[ok] 连板情绪收盘 ${closeId}：涨停 ${m.limitUp} · 炸板 ${m.brokenCount}(${m.brokenRate}%) · 最高 ${m.maxStreak} 板 · 情绪 ${m.score}(${m.level}) → data/limit/${closeId}.json`);
            console.log(`[ok] 索引 data/limit-index.json：共 ${items.length} 条${removed ? `，清理 ${removed} 条超期` : ''}`);
          }
        }
      } catch (e) {
        failed = true;
        console.error(`[fail] 收盘快照 ${closeId} 抓取失败：${e.message}`);
      }
    }
  } else {
    console.log(`[skip] 当前 ${t.hh}:${t.mm} 不在收盘窗口 15:00~16:00，不保存收盘快照`);
  }

  if (failed) process.exitCode = 1;
} catch (e) {
  console.error('[fail]', e.message);
  process.exitCode = 1;
}