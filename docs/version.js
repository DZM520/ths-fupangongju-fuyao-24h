/* 本机更新清单：电脑端服务随项目一起升级，手机 App 通过它判断是否有新版。 */
window.FuyaoVersion = {
  version: '13.7.25',
  apk: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotLocal.apk',
  exe: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotSetupCN.exe',
  date: '2026-12-18',
  notes: '安装包支持自选目录（默认优先非系统盘，数据保存在安装目录内）；开机自启改由应用内设置开关控制；设置页恢复原布局并精简说明；静态站迁移到新背景引擎并清理 404。',
  apkSha: 'b87d468487f59de8dd346166ff4e058114c1de2ec29667d95b9cbda6b8d07b82',
  exeSha: 'e0e6ab2e2f17e29f4abe2d0db7bdd949da27c47a3cb1d8aa4db3e403cf3815ea',
  apkSize: '1.3 MB',
  exeSize: '33.1 MB',
  url: 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/download/'
};
// 页面自身版本：所有页面的「当前版本」都以这个文件为唯一来源，不再各处硬编码
window.APP_VERSION = window.FuyaoVersion.version;
