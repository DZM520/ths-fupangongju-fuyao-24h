/* 本机更新清单：电脑端服务随项目一起升级，手机 App 通过它判断是否有新版。 */
window.FuyaoVersion = {
  version: '13.8.3',
  apk: 'https://github.com/DZM520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotLocal.apk',
  exe: 'https://github.com/DZM520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotSetupCN.exe',
  date: '2026-12-23',
  notes: '新增详细《使用说明》：安装前准备、Windows / 安卓安装、首次配置、七个页面与 K 线、数据备份同步和常见问题；下载页、GitHub Pages 与应用内「设置 → 关于与更新 → 使用说明」均可查看（应用内可离线）；同步说明笔记页全新安装为本地模式（保存本机、不含图片上传）。',
  apkSha: '5acce2c7d189be454da169708ba7d703e3f28203d2f3477e5745574e5bf55670',
  exeSha: '872462b279716afcfcc470f546eced88b6d3a8b9c78d7e11883bad8becad8042',
  apkSize: '1.8 MB',
  exeSize: '33.5 MB',
  url: 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/download/'
};
// 页面自身版本：所有页面的「当前版本」都以这个文件为唯一来源，不再各处硬编码
window.APP_VERSION = window.FuyaoVersion.version;