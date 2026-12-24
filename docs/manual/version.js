/* 本机更新清单：电脑端服务随项目一起升级，手机 App 通过它判断是否有新版。 */
window.FuyaoVersion = {
  version: '13.8.6',
  apk: 'https://github.com/DZM520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotLocal.apk',
  exe: 'https://github.com/DZM520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotSetupCN.exe',
  date: '2026-12-24',
  notes: '手机端高频上榜支持自定义时间、搜索定位、前N名次数与显示条数；系统公告弹窗样式优化；下载页与 Release 新增更新日志。',
  changes: [
    '手机端高频上榜页：新增最近 1/2/3/5/7 天、全部与自定义起止时间，支持搜索定位、前 N 名次数、显示前 N 只/全部；功能键区在 390/360/320 宽度下自动排布。',
    '系统公告弹窗：优化深色样式与配色，内容卡片、蓝色重点行与链接、圆角按钮，手机端 390/360/320 不溢出。',
    '更新日志：下载页新增「更新日志」卡片，GitHub Release 正文同步展示本版更新内容。'
  ],
  apkSha: 'a386e13cb82418dfd5ca611204537eec9bb72949ad7069ec7fa6d7d1b9e25857',
  exeSha: 'c21336e83a4c39d3296bdd82b014b0fa08ff3cc75f9cba453c2337e88c2bfb88',
  apkSize: '1.6 MB',
  exeSize: '33.5 MB',
  url: 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/download/'
};
// 页面自身版本：所有页面的「当前版本」都以这个文件为唯一来源，不再各处硬编码
window.APP_VERSION = window.FuyaoVersion.version;