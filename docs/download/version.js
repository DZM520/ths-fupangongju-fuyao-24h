/* 本机更新清单：电脑端服务随项目一起升级，手机 App 通过它判断是否有新版。 */
window.FuyaoVersion = {
  version: '13.8.0',
  apk: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotLocal.apk',
  exe: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotSetupCN.exe',
  date: '2026-12-22',
  notes: '运营增强版：新增存储看板与历史分时按月归档（近 60 交易日保留 1 分钟明细，更早自动并月压缩、看分时自动回查）、备份一键恢复（预览→恢复前快照→合并覆盖）、数据体检缓存（8 秒降到毫秒级）与盘前 09:00 缺档口径、设置页健康/存储/备份/CSV 分时导入面板、每日收盘复盘长图一键出图；更换新应用图标。',
  apkSha: '324513057f7f6ce9fdaad9bef1259ec70a22bb2b3702706b2559625d5a272ea6',
  exeSha: '4ae4802e3599e30eff26fcbf035afc24bf542f15b9c60b99f748d913b22a9be9',
  apkSize: '1.3 MB',
  exeSize: '33.2 MB',
  url: 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/download/'
};
// 页面自身版本：所有页面的「当前版本」都以这个文件为唯一来源，不再各处硬编码
window.APP_VERSION = window.FuyaoVersion.version;