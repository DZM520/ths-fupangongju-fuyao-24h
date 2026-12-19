/* 本机更新清单：电脑端服务随项目一起升级，手机 App 通过它判断是否有新版。 */
window.FuyaoVersion = {
  version: '13.7.39',
  apk: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotLocal.apk',
  exe: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotSetupCN.exe',
  date: '2026-12-19',
  notes: '打开 K 线改为纯层级覆盖：不再隐藏或改动导航条，iframe 页只临时抬高当前页层级，消除打开时的卡顿和页面跳动。',
  apkSha: 'f7a75045f38d4d146b07ad881105cba0b892d1d06efe6c13e4ff80a8f3706bb3',
  exeSha: 'ccc4ca62e2aab5274a9b417b34dfa7bf729333c1e3cd59f4dff428f95b6f03b3',
  apkSize: '1.1 MB',
  exeSize: '33.1 MB',
  url: 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/download/'
};
// 页面自身版本：所有页面的「当前版本」都以这个文件为唯一来源，不再各处硬编码
window.APP_VERSION = window.FuyaoVersion.version;