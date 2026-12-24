/* 本机更新清单：电脑端服务随项目一起升级，手机 App 通过它判断是否有新版。 */
window.FuyaoVersion = {
  version: '13.8.5',
  apk: 'https://github.com/DZM520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotLocal.apk',
  exe: 'https://github.com/DZM520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotSetupCN.exe',
  date: '2026-12-24',
  notes: '手机端 24h 修复连板数与概念列，新增高频上榜页并把操作栏排成 覆盖→高频→设置 一列；补齐系统公告弹窗能力。',
  apkSha: '76c26c78dcd0ec0a89c2c9143282176fadcf8f487b07fb037dcb4092bb5228e7',
  exeSha: '78f73d6f146204aff108aae3d2d01d730c32f375d85d00b2c927a7334c036f68',
  apkSize: '1.6 MB',
  exeSize: '33.5 MB',
  url: 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/download/'
};
// 页面自身版本：所有页面的「当前版本」都以这个文件为唯一来源，不再各处硬编码
window.APP_VERSION = window.FuyaoVersion.version;