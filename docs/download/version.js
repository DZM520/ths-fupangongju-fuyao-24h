/* 本机更新清单：电脑端服务随项目一起升级，手机 App 通过它判断是否有新版。 */
window.FuyaoVersion = {
  version: '13.7.34',
  apk: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotLocal.apk',
  exe: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotSetupCN.exe',
  date: '2026-12-19',
  notes: '日 K 图层顺序优化：均线和日期定位竖线画在蜡烛下方，K 线影线不再被遮挡。',
  apkSha: '',
  exeSha: 'fb380e20b8bbbbbcdbc0549fcd56c8905233f6a0895840c1540cde25a253d29b',
  apkSize: '1.1 MB',
  exeSize: '33.1 MB',
  url: 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/download/'
};
// 页面自身版本：所有页面的「当前版本」都以这个文件为唯一来源，不再各处硬编码
window.APP_VERSION = window.FuyaoVersion.version;