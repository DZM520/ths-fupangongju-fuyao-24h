/* 本机更新清单：电脑端服务随项目一起升级，手机 App 通过它判断是否有新版。 */
window.FuyaoVersion = {
  version: '13.8.8',
  apk: 'https://github.com/DZM520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotLocal.apk',
  exe: 'https://github.com/DZM520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotSetupCN.exe',
  date: '2026-12-25',
  notes: '修复桌面托盘恢复偶发空白与手机开屏卡顿；字号扩充到 7 档；新增历史公告回看。',
  changes: [
    '桌面托盘：修复从托盘恢复窗口时偶发只显示空白底色、卡顿的问题；重复点击托盘只响应一次，恢复后自动检查页面内容。',
    '手机开屏：记录列表改为一次读取摘要、不再逐条跨桥读全部历史；首屏采集任务延后执行，开屏更顺畅。',
    '字号：可选范围扩大为 10 / 12 / 14 / 16 / 18 / 20 / 22px 共 7 档。',
    '公告：新增「设置 → 关于与更新 → 历史公告」，可回看已归档公告；旧公告不再重复弹出。',
    '公告：已推送 GitHub 更名与地址变更公告（DZM520 → huuohuo，仓库改为 fuyao-hot）。'
  ],
  apkSha: '1016b14ce1921c12a657fea3650c879e11154518f6889e37be952cd655ea9a1a',
  exeSha: 'd34fc7713a5815d3e3c1f28a35f939cb192befacabe605983ebcad26f1ef8831',
  apkSize: '1.6 MB',
  exeSize: '33.5 MB',
  url: 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/download/'
};
// 页面自身版本：所有页面的「当前版本」都以这个文件为唯一来源，不再各处硬编码
window.APP_VERSION = window.FuyaoVersion.version;