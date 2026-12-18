/* 本机更新清单：电脑端服务随项目一起升级，手机 App 通过它判断是否有新版。 */
window.FuyaoVersion = {
  version: '13.7.26',
  apk: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotLocal.apk',
  exe: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotSetupCN.exe',
  date: '2026-12-18',
  notes: '开机自启由应用内开关统一控制（同步屏蔽旧版计划任务/守护启动）；安装包支持自选目录（默认优先非系统盘，数据随安装目录保存）；设置页保持原布局并精简说明；静态站迁移到新背景引擎。',
  apkSha: 'd6474db41d267905748760333c0c4323055ca7b747b84bb006ee8bbe0ccf6631',
  exeSha: '309d6468612dd7a3722e9406f642bec02b6ce678a4c8d3b1d0be6c13537b6b4c',
  apkSize: '1.3 MB',
  exeSize: '33.1 MB',
  url: 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/download/'
};
// 页面自身版本：所有页面的「当前版本」都以这个文件为唯一来源，不再各处硬编码
window.APP_VERSION = window.FuyaoVersion.version;
