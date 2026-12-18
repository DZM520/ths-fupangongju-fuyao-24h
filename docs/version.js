/* 本机更新清单：电脑端服务随项目一起升级，手机 App 通过它判断是否有新版。 */
window.FuyaoVersion = {
  version: '13.7.30',
  apk: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotLocal.apk',
  exe: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotSetupCN.exe',
  date: '2026-12-19',
  notes: '日K加载超时提示与一键重试；加载中不再残留上一只均线；鼠标单击不再误进分时，改为双击某根日K查看当天分时；本机日K加60秒缓存与东财/新浪兜底。',
  apkSha: '4522ee12cd1992698bce50c3909f90ca807027b702aedfbf9453844f58b267ae',
  exeSha: '9a4df2d22be0f8e84f4bff814e6a340c65c07edb8594ad1d813ce585cbd06d2e',
  apkSize: '1.3 MB',
  exeSize: '33.1 MB',
  url: 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/download/'
};
// 页面自身版本：所有页面的「当前版本」都以这个文件为唯一来源，不再各处硬编码
window.APP_VERSION = window.FuyaoVersion.version;