/* 本机更新清单：电脑端服务随项目一起升级，手机 App 通过它判断是否有新版。 */
window.FuyaoVersion = {
  version: '13.7.19',
  apk: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotLocal.apk',
  exe: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotSetupCN.exe',
  ios: 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/ios/index.html',
  date: '2026-12-14',
  notes: '高频页两处放开：①「前N名次数」下限从 5 改到 1，可统计「进第1名的档数」；②快捷区间改成 近1天/近2天/近3天/近5天/近7天/全部（原来的近6时、近12时取消，手机端默认近1天）。',
  apkSha: '17f3c59a2dccca9783ea7a50048404418b3799ddcca38f7c25b2c2aa2ecf9e9f',
  exeSha: 'ba8d0a072eb7d721f7fe466063bb5b0e3657c16b2b1a6538fbf0abaf41f36df8',
  apkSize: '2 MB',
  exeSize: '33.8 MB',
  url: 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/download/'
};
// 页面自身版本：所有页面的「当前版本」都以这个文件为唯一来源，不再各处硬编码
window.APP_VERSION = window.FuyaoVersion.version;
