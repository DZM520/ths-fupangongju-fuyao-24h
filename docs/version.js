/* 本机更新清单：电脑端服务随项目一起升级，手机 App 通过它判断是否有新版。 */
window.FuyaoVersion = {
  version: '13.7.32',
  apk: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotLocal.apk',
  exe: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotSetupCN.exe',
  date: '2026-12-19',
  notes: '设置页新增历史分时导入：填写通达信 vipdoc 目录即可一键导入 1 分钟线（新日期自动补、可选覆盖已有），手机端和静态站自动隐藏该区块。',
  apkSha: 'f2ccdf3260ed1e80a4411660ec8b6d50426c5b9730e3c027aaa100761af31743',
  exeSha: 'a82956c2f8f9f82e6b62ad771db58ecddda9847f2726d056de8a9c7c88f9750a',
  apkSize: '1.1 MB',
  exeSize: '33.1 MB',
  url: 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/download/'
};
// 页面自身版本：所有页面的「当前版本」都以这个文件为唯一来源，不再各处硬编码
window.APP_VERSION = window.FuyaoVersion.version;