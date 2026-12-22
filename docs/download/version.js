/* 本机更新清单：电脑端服务随项目一起升级，手机 App 通过它判断是否有新版。 */
window.FuyaoVersion = {
  version: '13.8.2',
  apk: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotLocal.apk',
  exe: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotSetupCN.exe',
  date: '2026-12-22',
  notes: '手机版设置面板适配：窄屏改为顶部横向分类导航 + 单列全宽内容，五类设置（连接与同步/外观/运行与导入/数据与备份/关于与更新）全部保留，不再左右挤压；输入框、卡片全宽可读，360/390 宽度无横向溢出；桌面端双栏布局不变。',
  apkSha: 'b1be5df93ccb2876a5a0a45dd7c492acf84d776d2885e3b9f987f318156ed87f',
  exeSha: '25a99d02107e6c7250d8ccdb0c00efee86be08fef5063de9b272b9e9296fd6a3',
  apkSize: '1.6 MB',
  exeSize: '33.5 MB',
  url: 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/download/'
};
// 页面自身版本：所有页面的「当前版本」都以这个文件为唯一来源，不再各处硬编码
window.APP_VERSION = window.FuyaoVersion.version;