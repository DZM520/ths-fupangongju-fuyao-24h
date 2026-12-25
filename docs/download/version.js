/* 本机更新清单：电脑端服务随项目一起升级，手机 App 通过它判断是否有新版。 */
window.FuyaoVersion = {
  version: '13.8.7',
  apk: 'https://github.com/DZM520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotLocal.apk',
  exe: 'https://github.com/DZM520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotSetupCN.exe',
  date: '2026-12-25',
  notes: '修复云端同步、立即抓取、删除记录后左侧记录列表命中 60 秒缓存、新记录迟迟不显示的问题。',
  changes: [
    '记录列表：修复云端同步、立即抓取、删除记录后仍命中 60 秒前端缓存、新记录迟迟不显示的问题。',
    '列表刷新：保留 60 秒缓存避免重复请求；同步、抓取、删除、手动刷新等操作强制重新拉取最新列表。'
  ],
  apkSha: '758c0136a4aa8506d3e6b3fc7c978224113b25fe7afd7d4f80eee8b790fc0738',
  exeSha: 'c6b50f274471be1e27bff6f925610e7c539136bc1318605c7f48cd795e102614',
  apkSize: '1.6 MB',
  exeSize: '33.5 MB',
  url: 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/download/'
};
// 页面自身版本：所有页面的「当前版本」都以这个文件为唯一来源，不再各处硬编码
window.APP_VERSION = window.FuyaoVersion.version;