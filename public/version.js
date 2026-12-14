/* 本机更新清单：电脑端服务随项目一起升级，手机 App 通过它判断是否有新版。 */
window.FuyaoVersion = {
  version: '13.7.18',
  apk: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotLocal.apk',
  exe: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotSetupCN.exe',
  ios: 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/ios/index.html',
  date: '2026-12-14',
  notes: '高频上榜：点名次序列改为左→右=最新→最早；「前N名」列改显示真正的进前N名档数（原来一直显示进前20名档数，3天区间全是72看着没区别）；点「上榜排行」可切换排序口径（按上榜档数 / 按前N名档数），选择本地记忆。',
  apkSha: '9d931417fbe728512603e05e16d2e6b36d65259c983cd323628f4dd43d8e12c1',
  exeSha: 'ba8d0a072eb7d721f7fe466063bb5b0e3657c16b2b1a6538fbf0abaf41f36df8',
  apkSize: '2 MB',
  exeSize: '33.8 MB',
  url: 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/download/'
};
// 页面自身版本：所有页面的「当前版本」都以这个文件为唯一来源，不再各处硬编码
window.APP_VERSION = window.FuyaoVersion.version;
