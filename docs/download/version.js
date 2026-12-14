/* 本机更新清单：电脑端服务随项目一起升级，手机 App 通过它判断是否有新版。 */
window.FuyaoVersion = {
  version: '13.7.17',
  apk: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotLocal.apk',
  exe: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotSetupCN.exe',
  ios: 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/ios/index.html',
  date: '2026-12-14',
  notes: '高频上榜：名次序列改为左→右=最新→最早；「前N名」列改为真的进前N名的档数（原来显示的是进前20名档数）；手机端列宽重排，右侧同花顺列不再被裁。',
  apkSha: '1bf24849b392afb5ea789cd02d61c1669dc8c9f0826281189a540a661a4b346e',
  exeSha: 'ba8d0a072eb7d721f7fe466063bb5b0e3657c16b2b1a6538fbf0abaf41f36df8',
  apkSize: '2 MB',
  exeSize: '33.8 MB',
  url: 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/download/'
};
// 页面自身版本：所有页面的「当前版本」都以这个文件为唯一来源，不再各处硬编码
window.APP_VERSION = window.FuyaoVersion.version;
