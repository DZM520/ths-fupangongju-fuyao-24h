/* 本机更新清单：电脑端服务随项目一起升级，手机 App 通过它判断是否有新版。 */
window.FuyaoVersion = {
  version: '13.7.21',
  apk: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotLocal.apk',
  exe: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotSetupCN.exe',
  date: '2026-12-15',
  notes: '高频页「按上榜」口径修正：原来数的是整张 100 名榜（几乎人人满档、排序退化成按最好名次），现在只数进顶部「前N名」的档数，超出前N名的名次灰显不计。',
  apkSha: 'd8c2e20f3c94d2404127a1f5a5cb737bbf7625540e3e74eec907aea30daa9ad3',
  exeSha: 'ba8d0a072eb7d721f7fe466063bb5b0e3657c16b2b1a6538fbf0abaf41f36df8',
  apkSize: '1.6 MB',
  exeSize: '33.8 MB',
  url: 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/download/'
};
// 页面自身版本：所有页面的「当前版本」都以这个文件为唯一来源，不再各处硬编码
window.APP_VERSION = window.FuyaoVersion.version;
