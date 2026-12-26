/* 聚焦 · 系统公告远程清单（发布源，改这份文件）
 *
 * 发布：改本文件 → pwsh -File scripts\publish-notice.ps1
 * 线上地址：https://fuyao-hot-update.github.io/notice.js
 * 生效范围：13.8.5 及以上版本（PC 网页 / Windows 桌面壳 / 安卓 App）；
 *          客户端每 60 秒拉一次、切回前台立即补查，只对未读且 active 的公告自动弹「系统公告」窗。
 *
 * 字段说明：
 *   updated  清单更新时间（仅备注）
 *   items    公告数组，第一条最新；每项：
 *     id      必填，唯一标识；同 id 只弹一次（已读记在用户本机）。想重新提醒已读用户 → 换新 id
 *     title   必填，公告标题（卡片顶部白色粗体）
 *     date    发布日期 YYYY-MM-DD（显示为「发布时间：2026年12月24日」）
 *     body    必填，正文行数组，每行一段：
 *               "# 文本" → 蓝色重点行（适合小标题 / 重要提示）
 *               "! 文本" → 灰色小字提示
 *               其余      → 白色正文
 *             行内支持 **加粗**、[文字](https://链接)；裸网址自动变蓝可点
 *     active  可选，false = 不再自动弹窗提醒，但保留在「历史公告」里可回看（默认 true）
 */
window.FuyaoNotices = {
  updated: '2026-12-26 11:10',
  items: [
    {
      id: '2026-12-26-github-rename-done',
      title: 'GitHub 更名完成公告',
      date: '2026-12-26',
      body: [
        '# 更名已完成',
        '聚焦的 GitHub 更名已经完成：个人用户名已由 **DZM520** 改为 **huuohuo**，项目仓库名已由 **ths-fupangongju-fuyao-24h** 改为 **fuyao-hot**。',
        '# 新地址',
        '新账号主页：https://github.com/huuohuo',
        '新仓库地址：https://github.com/huuohuo/fuyao-hot',
        '新项目主页：https://huuohuo.github.io/fuyao-hot/',
        '新下载页：https://huuohuo.github.io/fuyao-hot/download/',
        '旧链接不再保证跳转，请改用上面的新地址，并更新收藏夹书签。',
        '# 更新与下载',
        '应用内自动检查更新的固定地址（https://fuyao-hot-update.github.io/version.js）和公告地址（https://fuyao-hot-update.github.io/notice.js）保持不变；已安装的电脑端、安卓端无需重装，仍会正常收到版本更新提示。',
        '新版 13.8.9 已发布，应用内下载、使用说明和云端同步地址已同步切换到新地址；也可以直接前往新下载页重新下载安装包。',
        '软件功能、本地历史数据和使用方式均不变。',
        '# 遇到问题请联系',
        '如果出现无法更新、无法下载或其他异常，请发邮件至 **2981447643@qq.com**，并附上使用的版本号和问题截图，我们会尽快处理。',
        '! 感谢大家一直以来的支持，祝大家一路长红！'
      ]
    },
    {
      id: '2026-12-25-github-rename-huuohuo',
      title: 'GitHub 更名与地址变更公告',
      date: '2026-12-25',
      active: false,
      body: [
        '# 更名安排',
        '聚焦计划在近期完成 GitHub 更名：个人用户名由 **DZM520** 改为 **huuohuo**，项目仓库名由 **ths-fupangongju-fuyao-24h** 改为 **fuyao-hot**。改名生效时间以实际操作为准，届时旧链接会切换为新地址。',
        '# 变更后的地址',
        '新账号主页：https://github.com/huuohuo',
        '新仓库地址：https://github.com/huuohuo/fuyao-hot',
        '新项目主页：https://huuohuo.github.io/fuyao-hot/',
        '新下载页：https://huuohuo.github.io/fuyao-hot/download/',
        '原仓库地址、原下载页，以及对应的 Release 页面和收藏夹书签都会随更名变为新地址；旧链接可能失效或仅做临时跳转，请尽快改用上面的新地址。',
        '# 不受影响的部分',
        '应用内自动检查更新的固定地址（https://fuyao-hot-update.github.io/version.js）和公告地址（https://fuyao-hot-update.github.io/notice.js）保持不变；已安装的电脑端、安卓端无需重装，仍会正常收到版本更新提示。',
        '软件功能、本地历史数据和使用方式均不变；需要重新下载安装包时，请从新的下载页获取。',
        '# 遇到问题请联系',
        '如果更名后仍出现无法更新、无法下载或其他异常，请发邮件至 **2981447643@qq.com**，并附上使用的版本号和问题截图，我们会尽快处理。',
        '! 感谢大家一直以来的支持，祝大家一路长红！'
      ]
    },
    {
      id: '2026-12-24-github-rename',
      title: 'GitHub 更名事项公告',
      date: '2026-12-24',
      active: false,
      body: [
        '# 近期更名说明',
        '近期将对聚焦的 GitHub 账号和项目仓库进行更名。更名期间或完成后，旧的仓库链接、下载地址及自动更新地址可能暂时失效，部分用户可能遇到无法检查更新或无法下载新版的情况。',
        '# 已做的准备',
        '自动更新检查已切换到独立的固定地址，不再依赖个人账号名和仓库名；更名前也会同步更新下载页、更新清单与安装包地址，尽量保证大家能够正常更新和下载。',
        '# 遇到问题请联系',
        '如果后续仍出现无法更新、无法下载或其他问题，请发邮件至 2981447643@qq.com，并附上使用的版本号和问题截图，我们会尽快处理。',
        '! 感谢大家的理解与支持，祝大家一路长红！'
      ]
    }
  ]
};