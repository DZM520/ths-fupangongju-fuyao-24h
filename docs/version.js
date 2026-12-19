/* 本机更新清单：电脑端服务随项目一起升级，手机 App 通过它判断是否有新版。 */
window.FuyaoVersion = {
  version: '13.7.38',
  apk: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotLocal.apk',
  exe: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotSetupCN.exe',
  date: '2026-12-19',
  notes: '历史日期点开日 K：目标日影线加粗、定位虚线避开影线；分时主图补齐 09:30 开盘锚点；K 线弹窗全站统一并适当放大。',
  apkSha: '8d1ca4d63ade96f0b744ff208d60961fc2fbb8d9891434d254a9159a1ce8322f',
  exeSha: '32eea92259aa7237abbf44a03106aca5ec287f3e0d650167ee0ffd266a4827ab',
  apkSize: '1.1 MB',
  exeSize: '33.1 MB',
  url: 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/download/'
};
// 页面自身版本：所有页面的「当前版本」都以这个文件为唯一来源，不再各处硬编码
window.APP_VERSION = window.FuyaoVersion.version;