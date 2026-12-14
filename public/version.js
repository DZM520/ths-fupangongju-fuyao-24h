/* 本机更新清单：电脑端服务随项目一起升级，手机 App 通过它判断是否有新版。 */
window.FuyaoVersion = {
  version: '13.7.20',
  apk: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotLocal.apk',
  exe: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotSetupCN.exe',
  ios: 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/ios/index.html',
  date: '2026-12-14',
  notes: '安卓包瘦身：只保留 24h 一页，排名/高频/连板/情绪/笔记 5 页从安装包里彻底移除（导航也裁到只剩 24h）；网页版与电脑端不变，仍是全量。',
  apkSha: 'dd0558f0c935299b1c5093b1b23e251b721f89b757e3fe746f6efa13ef2dc786',
  exeSha: 'ba8d0a072eb7d721f7fe466063bb5b0e3657c16b2b1a6538fbf0abaf41f36df8',
  apkSize: '2 MB',
  exeSize: '33.8 MB',
  url: 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/download/'
};
// 页面自身版本：所有页面的「当前版本」都以这个文件为唯一来源，不再各处硬编码
window.APP_VERSION = window.FuyaoVersion.version;
