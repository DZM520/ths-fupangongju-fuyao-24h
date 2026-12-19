/* 本机更新清单：电脑端服务随项目一起升级，手机 App 通过它判断是否有新版。 */
window.FuyaoVersion = {
  version: '13.7.35',
  apk: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotLocal.apk',
  exe: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotSetupCN.exe',
  date: '2026-12-19',
  notes: '日 K 影线不再被均线和定位线遮挡；排名走势、高频上榜、历史热榜、连板情绪等榜单的 K 线弹窗上一名/下一名按当前页榜单顺序切换。',
  apkSha: '6d48f5a4abf77da30ae8c6f820185b70416420698ca2ac4a008c6a0a915b516e',
  exeSha: 'd4661749523bcfaa6bf1497bdf34e229fff44aef20c3716890fa04e120157010',
  apkSize: '1.1 MB',
  exeSize: '33.1 MB',
  url: 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/download/'
};
// 页面自身版本：所有页面的「当前版本」都以这个文件为唯一来源，不再各处硬编码
window.APP_VERSION = window.FuyaoVersion.version;