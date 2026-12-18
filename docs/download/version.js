/* 本机更新清单：电脑端服务随项目一起升级，手机 App 通过它判断是否有新版。 */
window.FuyaoVersion = {
  version: '13.7.28',
  apk: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotLocal.apk',
  exe: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotSetupCN.exe',
  date: '2026-12-18',
  notes: '时间段选择改为双月日历：先点开始日期、再点结束日期立即生效，起止时分可调；数据自动备份保留期提升到 500 天。',
  apkSha: '0903f3b3ac366af18f4cf3057c5e93a00c7d2027a474765e42cc075e63a7de3a',
  exeSha: '54ca58a7677d28c84c6a76ebc9f01190d804646224bf7ad512ed2e0054c07e96',
  apkSize: '1.3 MB',
  exeSize: '33.1 MB',
  url: 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/download/'
};
// 页面自身版本：所有页面的「当前版本」都以这个文件为唯一来源，不再各处硬编码
window.APP_VERSION = window.FuyaoVersion.version;
