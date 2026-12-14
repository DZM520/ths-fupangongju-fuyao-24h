/* 本机更新清单：电脑端服务随项目一起升级，手机 App 通过它判断是否有新版。 */
window.FuyaoVersion = {
  version: '13.7.15',
  apk: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotLocal.apk',
  exe: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotSetupCN.exe',
  ios: 'https://fuyao-hot-download-v2.app.workbuddy.host/ios/index.html?sharecode=POGJGT7FPB',
  date: '2026-12-14',
  notes: '手机端东财榜补齐 100 个名次：没进同花顺热榜的东财股票单列进「两榜并集」，现价涨幅由腾讯行情补；历史档连板/概念继续走本地涨停池。',
  apkSha: 'a4d1705388722c497c4e6f4fa0d6204e34c396e4fa1757897dcf6574f469c679',
  exeSha: 'ba8d0a072eb7d721f7fe466063bb5b0e3657c16b2b1a6538fbf0abaf41f36df8',
  apkSize: '2 MB',
  exeSize: '33.8 MB',
  url: 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/download/'
};
// 页面自身版本：所有页面的「当前版本」都以这个文件为唯一来源，不再各处硬编码
window.APP_VERSION = window.FuyaoVersion.version;
