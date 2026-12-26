/* 本机更新清单：电脑端服务随项目一起升级，手机 App 通过它判断是否有新版。 */
window.FuyaoVersion = {
  version: '13.8.9',
  apk: 'https://github.com/huuohuo/fuyao-hot/releases/latest/download/FuyaoHotLocal.apk',
  exe: 'https://github.com/huuohuo/fuyao-hot/releases/latest/download/FuyaoHotSetupCN.exe',
  date: '2026-12-26',
  notes: 'GitHub 更名完成：仓库、下载页与更新地址已切换到 huuohuo/fuyao-hot。',
  changes: [
    'GitHub 更名完成：个人用户名由 DZM520 改为 huuohuo，仓库名由 ths-fupangongju-fuyao-24h 改为 fuyao-hot。',
    '新仓库：https://github.com/huuohuo/fuyao-hot；新项目主页：https://huuohuo.github.io/fuyao-hot/；新下载页：https://huuohuo.github.io/fuyao-hot/download/。',
    '固定更新地址 https://fuyao-hot-update.github.io/version.js 和公告地址 https://fuyao-hot-update.github.io/notice.js 保持不变，已安装客户端无需重装。',
    '应用内下载链接、使用说明链接、云端同步地址和发布脚本同步切换到新地址。'
  ],
  apkSha: '65ff916cd91418aa11b6132186ad0ca3429a9970256f4a5633e4e37b54fc124d',
  exeSha: '6cb5677e45afec282456034e395f0624d5990b9577d12663114f93a1840ef9bd',
  apkSize: '1.6 MB',
  exeSize: '33.5 MB',
  url: 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/download/'
};
// 页面自身版本：所有页面的「当前版本」都以这个文件为唯一来源，不再各处硬编码
window.APP_VERSION = window.FuyaoVersion.version;