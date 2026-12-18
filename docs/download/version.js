/* 本机更新清单：电脑端服务随项目一起升级，手机 App 通过它判断是否有新版。 */
window.FuyaoVersion = {
  version: '13.7.29',
  apk: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotLocal.apk',
  exe: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotSetupCN.exe',
  date: '2026-12-19',
  notes: '从历史档点股票看日K时，自动定位到当天那根K线并高亮，读数显示当天行情与涨跌停状态。',
  apkSha: 'b67309075973bd590993fc064e1bbff3f1685c1765c3012253b17884aad13649',
  exeSha: 'd6657931484c7b1d942031265ba853655ec46a1ae567afaa8f0327453c8ceaf1',
  apkSize: '1.3 MB',
  exeSize: '33.1 MB',
  url: 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/download/'
};
// 页面自身版本：所有页面的「当前版本」都以这个文件为唯一来源，不再各处硬编码
window.APP_VERSION = window.FuyaoVersion.version;
