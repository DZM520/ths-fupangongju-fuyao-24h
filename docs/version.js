/* 本机更新清单：电脑端服务随项目一起升级，手机 App 通过它判断是否有新版。 */
window.FuyaoVersion = {
  version: '13.7.31',
  apk: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotLocal.apk',
  exe: 'https://github.com/dzm520/ths-fupangongju-fuyao-24h/releases/latest/download/FuyaoHotSetupCN.exe',
  date: '2026-12-19',
  notes: '历史分时导入：通达信分钟数据（src=tdx）与 CSV 导入缓存不再被昨收校验误判丢弃；次新股上市前 5 日无涨跌幅保留真实昨收，除权日仍用开盘价估算并标 preEst。',
  apkSha: 'dee7deee0d30c4a3e46b356f2840100c517b896f8b2699f354ef5c7899479be9',
  exeSha: 'ff67bd0a2451b5337138a72c43c7881dcdff7c8f90d27d7bbb3a95195e5cbb0d',
  apkSize: '1.1 MB',
  exeSize: '33.1 MB',
  url: 'https://dzm520.github.io/ths-fupangongju-fuyao-24h/download/'
};
// 页面自身版本：所有页面的「当前版本」都以这个文件为唯一来源，不再各处硬编码
window.APP_VERSION = window.FuyaoVersion.version;