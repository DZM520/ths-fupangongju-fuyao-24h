/**
 * 历史档补「连板高度」和「涨停原因」
 * ------------------------------------------------------------
 * 现状：data/records 里 rows 只有 rank/code/name/price/chg/heat/ex/em，
 *       没有 boardType（首板/2板/3板…），也没有 reason（概念）。
 *       这两样在电脑端是实时查 /api/limit/day 拿的，没落在记录里；
 *       云端抓取时也没写，所以手机翻历史档两列全是「—」。
 *
 * 做法：按「日期」分组，每个交易日调一次同花顺涨停池，
 *       把 code → { reason, boardType } 回填进每条记录的 rows，
 *       再重建 docs/records 供手机端读取。
 *
 * 用法：
 *   node scripts/backfill-board.mjs            # 只补缺的
 *   node scripts/backfill-board.mjs --force    # 全量重补
 *   node scripts/backfill-board.mjs --dry      # 不写盘，只报数
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchThsReasons } from './capture.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const REC_DIR = path.join(ROOT, 'data', 'records');

const FORCE = process.argv.includes('--force');
const DRY = process.argv.includes('--dry');

function ymdOf(id) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(id || ''));
  return m ? m[1] + m[2] + m[3] : '';
}

async function main() {
  if (!fs.existsSync(REC_DIR)) {
    console.error('[err] 找不到 data/records');
    process.exit(1);
  }
  const files = fs.readdirSync(REC_DIR).filter((f) => f.endsWith('.json') && f !== 'index.json');
  console.log(`[1/4] 记录 ${files.length} 条`);

  // 按日期分组
  const byDate = new Map();
  for (const f of files) {
    const id = f.replace(/\.json$/, '');
    const ymd = ymdOf(id);
    if (!ymd) continue;
    if (!byDate.has(ymd)) byDate.set(ymd, []);
    byDate.get(ymd).push(f);
  }
  const dates = [...byDate.keys()].sort();
  console.log(`[2/4] 涉及 ${dates.length} 个日期：${dates[0]} … ${dates[dates.length - 1]}`);

  // 逐日抓涨停池
  const pool = new Map(); // ymd -> { code: {reason, boardType} }
  let okDays = 0, failDays = 0;
  for (const ymd of dates) {
    process.stdout.write(`       抓 ${ymd} … `);
    try {
      const map = await fetchThsReasons(ymd);
      const n = map && typeof map.size === 'number' ? map.size : 0;
      pool.set(ymd, map || {});
      okDays++;
      console.log(`${n} 只`);
    } catch (e) {
      failDays++;
      console.log(`失败 ${e.message}`);
    }
    await new Promise((r) => setTimeout(r, 350)); // 别打太快，防限流
  }
  console.log(`[3/4] 涨停池成功 ${okDays} 天 / 失败 ${failDays} 天`);

  // 回填
  let recTouched = 0, rowFilled = 0;
  for (const [ymd, flist] of byDate) {
    const map = pool.get(ymd);
    if (!map || !map.size) continue;
    for (const f of flist) {
      const p = path.join(REC_DIR, f);
      let rec;
      try {
        rec = JSON.parse(fs.readFileSync(p, 'utf8'));
      } catch { continue; }
      if (!Array.isArray(rec.rows)) continue;
      let changed = 0;
      for (const r of rec.rows) {
        if (!r) continue;
        const code = String(r.ticker || r.code || '').padStart(6, '0');
        if (!code || code === '000000') continue;
        const hit = map.get(code);
        if (!hit) continue;
        if (FORCE || !r.boardType) { r.boardType = hit.boardType || ''; changed++; }
        if (FORCE || !r.reason) { r.reason = hit.reason || ''; changed++; }
      }
      if (changed) {
        recTouched++;
        rowFilled += changed;
        if (!DRY) fs.writeFileSync(p, JSON.stringify(rec, null, 2), 'utf8');
      }
    }
  }
  console.log(`[4/4] 回填 ${recTouched} 条记录 / ${rowFilled} 个字段${DRY ? '（dry，未写盘）' : ''}`);

  if (!DRY) {
    console.log('       重建 docs/records …');
    const { writeRecordFeed } = await import('./capture.mjs');
    writeRecordFeed();
  }
}

main().catch((e) => {
  console.error('[fatal]', e.stack || e.message);
  process.exit(1);
});
