/* 本机更新清单：电脑端服务随项目一起升级，手机 App 通过它判断是否有新版。 */
window.FuyaoVersion = {
  version: '13.7.14',
  apk: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotLocal.apk',
  exe: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotSetupCN.exe',
  ios: 'https://fuyao-hot-download-v2.app.workbuddy.host/ios/index.html?sharecode=POGJGT7FPB',
  date: '2026-12-14',
  notes: '手机端历史档修复：原生层补上 /api/limit/day，历史档的连板数/概念改用本地涨停池（原来整列显示「—」），表头与列宽和最近一档完全对齐。',
  apkSha: '7eb1125b344f9ab1a7cd28a14398573735af688df9a95fc83f6c3d030265cc59',
  exeSha: '13515bd8d3ff4a8793f08f239606b15f3aa9d1fef71632411d6f99c8529ab196',
  apkSize: '2 MB',
  exeSize: '33.8 MB',
  url: 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/download/'
};
// 页面自身版本：所有页面的「当前版本」都以这个文件为唯一来源，不再各处硬编码
window.APP_VERSION = window.FuyaoVersion.version;
