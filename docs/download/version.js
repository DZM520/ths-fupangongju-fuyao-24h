/* 本机更新清单：电脑端服务随项目一起升级，手机 App 通过它判断是否有新版。 */
window.FuyaoVersion = {
  version: '13.7.16',
  apk: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotLocal.apk',
  exe: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotSetupCN.exe',
  ios: 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/ios/index.html',
  date: '2026-12-14',
  notes: '安卓端「记录管理」删除加墓碑：手删的档不再被整点补抓或云同步写回；云端历史档补齐连板高度与概念，东财补全随档保留。',
  apkSha: '1d34db6862c6678caeeb9dcad87cf0968c517714604eeb19f70bcc98d4f3dd9f',
  exeSha: 'ba8d0a072eb7d721f7fe466063bb5b0e3657c16b2b1a6538fbf0abaf41f36df8',
  apkSize: '2 MB',
  exeSize: '33.8 MB',
  url: 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/download/'
};
// 页面自身版本：所有页面的「当前版本」都以这个文件为唯一来源，不再各处硬编码
window.APP_VERSION = window.FuyaoVersion.version;
