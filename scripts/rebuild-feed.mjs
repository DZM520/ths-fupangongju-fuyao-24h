// 仅重建 docs/records（不动抓取、不动 data）。
// 用于：capture 因"本小时已抓过"skipped 时，仍要把历史档按新格式重建一遍。
// 依赖 capture.mjs 里已 export 的 writeRecordFeed()。
import { writeRecordFeed } from './capture.mjs';

const idx = writeRecordFeed();
console.log(`[ok] rebuild-feed：${idx.total} 个时刻`);
