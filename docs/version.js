/* 本机更新清单：电脑端服务随项目一起升级，手机 App 通过它判断是否有新版。 */
window.FuyaoVersion = {
  version: '13.7.27',
  apk: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotLocal.apk',
  exe: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotSetupCN.exe',
  date: '2026-12-18',
  notes: '每日自动备份（保留 30 天，设置一开机就补跑）；下载页支持 SHA-256 校验安装包；时点连板快照失败自动重试一次；状态接口提速约 10 倍；清理 21MB 冗余数据；修正把已删除计划任务误报成"仍在自启"的问题。',
  apkSha: '652cc39bc754a126433c4e4a42a8c0a0fc7b1bb4958fe2175433f638ffbc4204',
  exeSha: '12131591fa549c0386bb22403ec31901e4d11ad469f000cb482f09fd3001257f',
  apkSize: '1.3 MB',
  exeSize: '33.1 MB',
  url: 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/download/'
};
// 页面自身版本：所有页面的「当前版本」都以这个文件为唯一来源，不再各处硬编码
window.APP_VERSION = window.FuyaoVersion.version;
