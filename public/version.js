/* 本机更新清单：电脑端服务随项目一起升级，手机 App 通过它判断是否有新版。 */
window.FuyaoVersion = {
  version: '13.8.4',
  apk: 'https://github.com/DZM520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotLocal.apk',
  exe: 'https://github.com/DZM520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotSetupCN.exe',
  date: '2026-12-24',
  notes: '更新检查改走独立固定地址，更换 GitHub 用户名或仓库名后仍可收到升级提示；清理已失效的备用更新源。',
  apkSha: '1c6eeac63bbc0067ecd9b7599c7e72814c1d590b87881c667b1fc96181017ddb',
  exeSha: '8e50c32492c97785e52e8506a5f8633c6b7190efabc80c134edae884573138a1',
  apkSize: '1.6 MB',
  exeSize: '33.5 MB',
  url: 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/download/'
};
// 页面自身版本：所有页面的「当前版本」都以这个文件为唯一来源，不再各处硬编码
window.APP_VERSION = window.FuyaoVersion.version;