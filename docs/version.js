/* 本机更新清单：电脑端服务随项目一起升级，手机 App 通过它判断是否有新版。 */
window.FuyaoVersion = {
  version: '13.7.33',
  apk: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotLocal.apk',
  exe: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotSetupCN.exe',
  date: '2026-12-19',
  notes: '设置页历史分时导入新增「每日自动导入」：开启后每 15 分钟检测通达信 vipdoc，有新的交易日就自动增量写入 1 分钟线，不用再手动点。',
  apkSha: '42e0c67857964c65c000598fdc23f9f9516ac4818e1b1288396f57283e3df917',
  exeSha: '6eb1ade8845306ddf3887a5cadafaab2080e739763973c01603bf9e088b68ea8',
  apkSize: '1.1 MB',
  exeSize: '33.1 MB',
  url: 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/download/'
};
// 页面自身版本：所有页面的「当前版本」都以这个文件为唯一来源，不再各处硬编码
window.APP_VERSION = window.FuyaoVersion.version;