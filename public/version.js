/* 本机更新清单：电脑端服务随项目一起升级，手机 App 通过它判断是否有新版。 */
window.FuyaoVersion = {
  version: '13.8.2',
  apk: 'https://github.com/DZM520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotLocal.apk',
  exe: 'https://github.com/DZM520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotSetupCN.exe',
  date: '2026-12-23',
  notes: '手机版设置面板适配：窄屏改为顶部横向分类导航 + 单列全宽内容，五类设置全部保留，不再左右挤压；桌面端修复浅色渐变主题右侧滚动条黑线，并恢复 GitHub Release 云端直链下载；修复 Windows 安装包安装确认弹窗中文乱码。',
  apkSha: 'ede13c5f34405da1ba32d83b3c9fe3a2de5fad810ba4dbdb5cb6f4326fd39b5a',
  exeSha: '4c1ccc8ff4a390cde98037feefcff7d57c7642a5782d947a1faf15010ae0e1cf',
  apkSize: '1.8 MB',
  exeSize: '33.5 MB',
  url: 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/download/'
};
// 页面自身版本：所有页面的「当前版本」都以这个文件为唯一来源，不再各处硬编码
window.APP_VERSION = window.FuyaoVersion.version;