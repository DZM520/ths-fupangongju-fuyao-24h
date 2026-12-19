/* 本机更新清单：电脑端服务随项目一起升级，手机 App 通过它判断是否有新版。 */
window.FuyaoVersion = {
  version: '13.7.36',
  apk: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotLocal.apk',
  exe: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotSetupCN.exe',
  date: '2026-12-19',
  notes: '历史热榜名次按当日榜单顺序连续编号（1～30），不再出现“30 只”却跳号 10、22。',
  apkSha: '41bf8a2f0a64b22e0576a304d855e08c776071218b643d68932e912c8e258547',
  exeSha: 'b7bbcb0b847201b0311a47777bb775d13c81d395aac8dbf03dae9d4d848f4ff4',
  apkSize: '1.1 MB',
  exeSize: '33.1 MB',
  url: 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/download/'
};
// 页面自身版本：所有页面的「当前版本」都以这个文件为唯一来源，不再各处硬编码
window.APP_VERSION = window.FuyaoVersion.version;