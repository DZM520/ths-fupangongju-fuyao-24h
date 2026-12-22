/* 本机更新清单：电脑端服务随项目一起升级，手机 App 通过它判断是否有新版。 */
window.FuyaoVersion = {
  version: '13.8.1',
  apk: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotLocal.apk',
  exe: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotSetupCN.exe',
  date: '2026-12-22',
  notes: '体验重构版：设置面板改为居中双栏（左侧搜索+分类导航+账号卡，右侧白底卡片行），全站所有页面统一同一套设置；备份保留天数、分时保存天数全部支持用户自定义、无上限；全站大区块支持拖拽按比例调整（鼠标移到区块分隔处拖动，不显示分割线，双击复位、设置可复位、比例持久化、手机端自动恢复）；笔记页整页重写（列表固定一屏内部滚动、正文新排版独立滚动、编辑态重构）；历史热榜补充每只个股当时信息（当时价、涨跌幅、热度、涨停/连板/炸板原因）；更换新应用图标。',
  apkSha: '3b9446b889261ff4f78ea69d49b7754081543a66c7f4b1f7e4e4a972cb4db414',
  exeSha: 'cdd3a20e7538ffb6648c8a5a4d11cabf3f0321b837b94ca2515ddea7822de956',
  apkSize: '1.6 MB',
  exeSize: '33.5 MB',
  url: 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/download/'
};
// 页面自身版本：所有页面的「当前版本」都以这个文件为唯一来源，不再各处硬编码
window.APP_VERSION = window.FuyaoVersion.version;