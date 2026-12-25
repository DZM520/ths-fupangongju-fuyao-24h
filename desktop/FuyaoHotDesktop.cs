using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

// 任务栏按钮和 Alt+Tab 显示的文案来自 exe 的 Title/Description，
// 不设就会退回文件名「FuyaoHot」，跟窗口标题「聚焦」对不上。
[assembly: System.Reflection.AssemblyTitle("聚焦")]
[assembly: System.Reflection.AssemblyDescription("聚焦 · 24h 热榜复盘")]
[assembly: System.Reflection.AssemblyProduct("聚焦")]

namespace FuyaoHot.Desktop
{
    internal static class Program
    {
        [DllImport("user32.dll")]
        private static extern bool SetProcessDPIAware();

        [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
        private static extern int SetCurrentProcessExplicitAppUserModelID(string appId);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern IntPtr FindWindow(string lpClassName, string lpWindowName);

        [DllImport("user32.dll")]
        private static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

        [DllImport("user32.dll")]
        private static extern bool SetForegroundWindow(IntPtr hWnd);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern int RegisterWindowMessage(string lpString);

        [DllImport("user32.dll")]
        private static extern bool PostMessage(IntPtr hWnd, int Msg, IntPtr wParam, IntPtr lParam);

        // 自定义消息：第二次启动时通知已在运行的实例「把窗口拿出来」。
        // 只用 ShowWindow 不够——窗口缩到托盘时 ShowInTaskbar 已置 false，跨进程改不了它，
        // 恢复后任务栏上就找不到窗口了。走消息让实例自己 ShowFromTray()。
        internal static readonly int WM_SHOW = RegisterWindowMessage("FuyaoHot.Show");

        // explorer 重启（任务栏重建）会广播这条消息。所有已注册的托盘图标在重启后都会丢，
        // 程序必须自己重新注册，否则用户看到的就是「图标突然没了、程序还在后台跑」。
        internal static readonly int WM_TASKBARCREATED = RegisterWindowMessage("TaskbarCreated");

        internal const string WindowTitle = "聚焦";

        internal static readonly string LogPath =
            Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "run.log");

        internal static void Log(string msg)
        {
            try
            {
                File.AppendAllText(LogPath,
                    DateTime.Now.ToString("HH:mm:ss.fff") + "  " + msg + Environment.NewLine,
                    Encoding.UTF8);
            }
            catch { }
        }

        // 开机自启统一由应用内「设置 → 运行状态」开关控制（server.js /api/autostart），
        // 壳不再在启动时自动注册计划任务。

        [STAThread]
        private static void Main()
        {
            // 注意：这里不能清日志——第二实例启动时也会走到 Main，
            // 一清就把正在运行的主实例日志抹掉了（实测过）。清空动作放到拿到单实例锁之后。
            AppDomain.CurrentDomain.UnhandledException += delegate(object s, UnhandledExceptionEventArgs a)
            {
                Log("UNHANDLED: " + a.ExceptionObject);
            };
            Application.ThreadException += delegate(object s, ThreadExceptionEventArgs a)
            {
                Log("THREAD: " + a.Exception);
            };

            // 应用内关闭开机自启后，旧计划任务 / Run 仍可能以 --min 拉起壳：读到停用标记直接退出。
            bool autoMin = false;
            foreach (string arg in Environment.GetCommandLineArgs())
            {
                if (string.Equals(arg, "--min", StringComparison.OrdinalIgnoreCase)) { autoMin = true; break; }
            }
            if (autoMin)
            {
                try
                {
                    string offFlag = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "data", "autostart.off.flag");
                    if (File.Exists(offFlag))
                    {
                        Log("autostart disabled by app setting; exit --min");
                        return;
                    }
                }
                catch { }
            }

            bool created;
            Mutex mutex = new Mutex(true, @"Local\FuyaoHotDesktop.Instance", out created);

            // 唤醒信号：窗口缩到托盘后句柄会失效，靠窗口消息叫不醒它（实测 PostMessage 打不动），
            // 改用命名事件——第二次启动 Set 一下，主实例的后台线程收到就 ShowFromTray。
            EventWaitHandle activate = null;
            try { activate = new EventWaitHandle(false, EventResetMode.AutoReset, @"Local\FuyaoHot.Activate"); }
            catch { }

            if (!created)
            {
                bool opened = false;
                try
                {
                    EventWaitHandle ev;
                    if (EventWaitHandle.TryOpenExisting(@"Local\FuyaoHot.Activate", out ev))
                    {
                        ev.Set();
                        ev.Dispose();
                        opened = true;
                    }
                }
                catch (Exception ex) { Log("second: activate failed: " + ex.Message); }
                Log("second instance: opened=" + opened);
                // 兜底：万一事件没建成，退回找窗口
                IntPtr h0 = FindWindow(null, WindowTitle);
                if (h0 != IntPtr.Zero) { ShowWindow(h0, 9); SetForegroundWindow(h0); }
                return;
            }
            Log("activate handle ok=" + (activate != null));

            try { SetProcessDPIAware(); }
            catch { }

            // 拿到单实例锁之后才清日志，避免第二实例抹掉主实例的运行记录
            try { File.WriteAllText(LogPath, "", Encoding.UTF8); }
            catch { }
            Log("main start (primary)");
            // 用户手动启动 = 重新启用自启，清掉上次「退出」留下的标记
            try
            {
                string rev = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "userdata", "no-autostart.flag");
                if (File.Exists(rev)) { File.Delete(rev); Log("exit flag cleared"); }
            }
            catch (Exception ex) { Log("exit flag clear failed: " + ex.Message); }

            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            // 不设 AppUserModelID，任务栏按钮会退回 exe 文件名（FuyaoHot），跟标题「聚焦」对不上
            try { SetCurrentProcessExplicitAppUserModelID("FuyaoHot.Desktop"); }
            catch { }

            MainForm form = new MainForm();
            if (activate != null)
            {
                Thread th = new Thread(delegate ()
                {
                    while (true)
                    {
                        bool got = false;
                        try { got = activate.WaitOne(); }
                        catch (Exception ex) { Program.Log("wait loop error: " + ex.Message); return; }
                        if (!got) continue;
                        Program.Log("activate signal received");
                        try
                        {
                            if (form.IsDisposed) return;
                            form.RequestActivate();
                        }
                        catch { }
                    }
                });
                th.IsBackground = true;
                th.Start();
            }
            Application.Run(form);
            GC.KeepAlive(mutex);
        }
    }

    internal sealed class MainForm : Form
    {
        private readonly string _root;
        private readonly int _port;
        private readonly WebView2 _web;
        private Process _node;
        private bool _ownNode;
        private bool _closing;
        private NotifyIcon _tray;
        private bool _reallyExit;
        private bool _trayTipShown;
        private bool _startMin;
        private volatile bool _activateRequested;
        private System.Windows.Forms.Timer _wakeTimer;
        private System.Windows.Forms.Timer _startHideTimer;
        private long _lastTrayClickTick;

        // 用扩展样式控制任务栏按钮，代替 ShowInTaskbar。
        // ShowInTaskbar 的 setter 会 RecreateHandle（销毁并重建窗口句柄）：
        // WebView2 的子窗口挂在这个句柄上，重建时初始化中的会抛 E_ABORT，
        // 已初始化的会丢渲染面 —— 表现就是「点 × 后屏幕上留一个只有底色的空壳窗口」。
        [DllImport("user32.dll")]
        private static extern bool IsIconic(IntPtr hWnd);
        [DllImport("user32.dll")]
        private static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
        [DllImport("user32.dll")]
        private static extern bool IsWindowVisible(IntPtr hWnd);
        [DllImport("user32.dll")]
        private static extern bool SetForegroundWindow(IntPtr hWnd);

        private const int SW_HIDE = 0;
        private const int SW_SHOW = 5;
        private const int SW_RESTORE = 9;

        internal MainForm()
        {
            _root = LocateRoot();
            _port = ReadPort();
            _startMin = HasArg("--min");

            Text = Program.WindowTitle;
            AutoScaleMode = AutoScaleMode.None;
            StartPosition = FormStartPosition.CenterScreen;
            MinimumSize = new Size(880, 560);
            BackColor = Color.FromArgb(247, 222, 208);
            try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); }
            catch { }
            RestoreWindowState();

            _web = new WebView2();
            _web.Dock = DockStyle.Fill;
            _web.DefaultBackgroundColor = Color.FromArgb(247, 222, 208);
            Controls.Add(_web);
            Program.Log("form ctor ok, root=" + _root + " port=" + _port);
        }

        internal void RequestActivate()
        {
            _activateRequested = true;
        }

        private void OnWakeTick(object sender, EventArgs e)
        {
            if (!_activateRequested) return;
            _activateRequested = false;
            Program.Log("wake tick -> ShowFromTray");
            ShowFromTray();
        }

        private void InitTray()
        {
            try
            {
                _tray = new NotifyIcon();
                _tray.Icon = LoadAppIcon();
                _tray.Text = "聚焦";
                _tray.Visible = true;
                Program.Log("tray visible=" + _tray.Visible + " text=" + _tray.Text);

                ContextMenuStrip menu = new ContextMenuStrip();
                menu.Items.Add("打开主界面", null, delegate { ShowFromTray(); });
                menu.Items.Add("在浏览器中打开", null, delegate { OpenInBrowser(); });
                menu.Items.Add("重新加载页面", null, delegate { ReloadCurrent(); });
                menu.Items.Add(new ToolStripSeparator());
                menu.Items.Add("退出聚焦", null, delegate { ExitApp(); });
                _tray.ContextMenuStrip = menu;
                // Windows 托盘惯例是左键单击就打开（fly-island 等 Tauri 应用也是这个行为）。
                // 双击会连续触发两次 MouseClick；重复唤起会做两遍显示/布局，实测容易把
                // WebView2 合成面留在空白底色，这里 450ms 内的第二次点击直接忽略。
                _tray.MouseClick += delegate(object s2, MouseEventArgs e2)
                {
                    if (e2.Button != MouseButtons.Left) return;
                    long now = Stopwatch.GetTimestamp();
                    if (_lastTrayClickTick > 0 && (now - _lastTrayClickTick) * 1000 / Stopwatch.Frequency < 450) return;
                    _lastTrayClickTick = now;
                    ShowFromTray();
                };
                Program.Log("tray menu attached, text=" + _tray.Text);

                // 托盘图标位置交给系统管：Windows 11 默认把它放进「隐藏的图标」溢出面板，
                // 用户也可以在「设置 → 个性化 → 任务栏 → 其他系统托盘图标」里自己调。
                // 曾经为了让图标可见强制写过 IsPromoted=1，但那会把它钉死在任务栏、剥夺用户选择，已撤掉。
                Program.Log("tray menu attached, text=" + _tray.Text);
            }
            catch (Exception ex) { Program.Log("tray failed: " + ex.Message); }
        }

        // 托盘图标优先用 exe 内嵌的 favicon，取不到再退回系统默认图标
        private Icon LoadAppIcon()
        {
            try
            {
                string exe = System.Reflection.Assembly.GetExecutingAssembly().Location;
                Icon ico = Icon.ExtractAssociatedIcon(exe);
                if (ico != null) return ico;
            }
            catch (Exception ex) { Program.Log("icon extract failed: " + ex.Message); }
            return SystemIcons.Application;
        }

        // 留作手动工具：把图标钉到任务栏（IsPromoted=1）。默认不再调用，见 InitTray 注释。
        // 写完需要重启 explorer 才生效。
        internal static void EnsureTrayPromoted()
        {
            try
            {
                string exe = System.Reflection.Assembly.GetExecutingAssembly().Location;
                using (Microsoft.Win32.RegistryKey root = Microsoft.Win32.Registry.CurrentUser.OpenSubKey(
                    @"Control Panel\NotifyIconSettings", true))
                {
                    if (root == null) { Program.Log("tray promote: key missing"); return; }
                    foreach (string sub in root.GetSubKeyNames())
                    {
                        using (Microsoft.Win32.RegistryKey item = root.OpenSubKey(sub, true))
                        {
                            if (item == null) continue;
                            object path = item.GetValue("ExecutablePath");
                            if (path == null) continue;
                            if (!string.Equals(path.ToString(), exe, StringComparison.OrdinalIgnoreCase)) continue;

                            object promoted = item.GetValue("IsPromoted");
                            int v = promoted == null ? 0 : Convert.ToInt32(promoted);
                            if (v != 1)
                            {
                                item.SetValue("IsPromoted", 1, Microsoft.Win32.RegistryValueKind.DWord);
                                Program.Log("tray promoted -> " + sub);
                            }
                            else { Program.Log("tray already promoted -> " + sub); }
                            return;
                        }
                    }
                    Program.Log("tray promote: no entry for this exe yet");
                }
            }
            catch (Exception ex) { Program.Log("tray promote failed: " + ex.Message); }
        }

        private void OpenInBrowser()
        {
            try { Process.Start("http://127.0.0.1:" + _port + "/"); }
            catch (Exception ex) { Program.Log("open browser failed: " + ex.Message); }
        }

        private void ReloadCurrent()
        {
            try { if (_web.CoreWebView2 != null) _web.CoreWebView2.Reload(); }
            catch (Exception ex) { Program.Log("reload failed: " + ex.Message); }
        }

        private void ExitApp()
        {
            _reallyExit = true;
            // 给守护留个标记：用户是主动退出的，别再自动拉起来
            try
            {
                string dir = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "userdata");
                Directory.CreateDirectory(dir);
                File.WriteAllText(Path.Combine(dir, "no-autostart.flag"), DateTime.Now.ToString("s"));
            }
            catch (Exception ex) { Program.Log("exit flag failed: " + ex.Message); }
            Close();
        }

        private bool _trayHidden;
        private bool _wasMaximized;

        private void HideToTray(bool tip)
        {
            try
            {
                // 只隐藏顶层窗口，不动 _web.Visible：
                // WebView2 在被父窗口 SW_HIDE 后仍保留合成面；而先设 _web.Visible=false 再恢复，
                // 偶发合成面不重建，窗口只剩米色底（用户反馈的托盘恢复空白）。
                _wasMaximized = WindowState == FormWindowState.Maximized;
                ShowWindow(Handle, SW_HIDE);
                _trayHidden = true;
                Program.Log("hidden to tray, wasMax=" + _wasMaximized);
                if (tip && _tray != null && !_trayTipShown)
                {
                    _trayTipShown = true;
                    _tray.ShowBalloonTip(4000, "聚焦",
                        "已收到托盘。图标在任务栏右下角，点一下就能打开。", ToolTipIcon.Info);
                }
            }
            catch (Exception ex) { Program.Log("hide to tray failed: " + ex.Message); }
        }

        internal void ShowFromTray()
        {
            try
            {
                bool wasHidden = _trayHidden || !IsWindowVisible(Handle);
                _trayHidden = false;
                // 先按原状态显示，真被最小化了再单独恢复
                ShowWindow(Handle, SW_SHOW);
                if (IsIconic(Handle)) ShowWindow(Handle, SW_RESTORE);
                SetForegroundWindow(Handle);
                Program.Log("show: vis=" + IsWindowVisible(Handle) + " min=" + IsIconic(Handle) +
                            " state=" + WindowState + " wasHidden=" + wasHidden + " webVis=" + _web.Visible);

                // 窗口本来就是可见的（例如重复唤起），只把它提到前台，不再重复布局
                if (!wasHidden && _web.Visible) return;

                BeginInvoke(new Action(delegate
                {
                    try
                    {
                        if (_web.Width <= 0 || _web.Height <= 0) PerformLayout();
                        if (!_web.Visible) _web.Visible = true;
                        // 宽度 ±1 nudge 让 WinForms 真实下发一次 SetBounds，必要时重建 WebView2 合成面
                        int ww = _web.Width, hh = _web.Height, lx = _web.Left, ty = _web.Top;
                        if (ww > 2 && hh > 2)
                        {
                            _web.SetBounds(lx, ty, ww - 1, hh);
                            _web.SetBounds(lx, ty, ww, hh);
                        }
                        _web.Refresh();
                        Program.Log("shown: state=" + WindowState + " client=" + ClientSize.Width + "x" + ClientSize.Height +
                                    " web=" + _web.Width + "x" + _web.Height + " reload=0");
                        ShotSoon(_web.CoreWebView2, 2500);
                        if (wasHidden) VerifyShownContent(_web.CoreWebView2);
                    }
                    catch (Exception ex2) { Program.Log("post-show layout failed: " + ex2.Message); }
                }));
            }
            catch (Exception ex) { Program.Log("show from tray failed: " + ex.Message); }
        }

        // 托盘恢复后的兜底自检：抓一张 WebView2 预览，如果整屏几乎只有一种底色，
        // 说明合成面确实没恢复（而不是页面加载慢），自动 Reload 一次把画面救回来。
        // 正常有内容时只多一次很轻的预览抓取，不会打断当前页面。
        private async void VerifyShownContent(CoreWebView2 core)
        {
            if (core == null) return;
            try
            {
                await Task.Delay(900);
                if (_closing || _trayHidden || !Visible || !IsWindowVisible(Handle)) return;
                using (MemoryStream ms = new MemoryStream())
                {
                    await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, ms);
                    ms.Position = 0;
                    using (Bitmap bmp = new Bitmap(ms))
                    {
                        int w = bmp.Width, h = bmp.Height;
                        if (w < 16 || h < 16) return;
                        Dictionary<int, int> counts = new Dictionary<int, int>();
                        int total = 0, max = 0;
                        for (int gy = 0; gy < 12; gy++)
                        {
                            for (int gx = 0; gx < 20; gx++)
                            {
                                int px = (int)((gx + 0.5) * w / 20.0);
                                int py = (int)((gy + 0.5) * h / 12.0);
                                Color c = bmp.GetPixel(px, py);
                                int key = ((c.R >> 4) << 8) | ((c.G >> 4) << 4) | (c.B >> 4);
                                int n;
                                counts.TryGetValue(key, out n);
                                n++;
                                counts[key] = n;
                                total++;
                                if (n > max) max = n;
                            }
                        }
                        double ratio = total > 0 ? (double)max / total : 0;
                        Program.Log("content check: ratio=" + ratio.ToString("0.###") + " colors=" + counts.Count);
                        if (ratio > 0.97)
                        {
                            Program.Log("blank after tray restore -> reload");
                            core.Reload();
                        }
                    }
                }
            }
            catch (Exception ex) { Program.Log("content check failed: " + ex.Message); }
        }

        // 调试用：延迟抓一张 WebView2 自身渲染结果，落盘到 userdata。
        // 只有显式设置 FUYAO_DEBUG_SHOT=1 才执行，平时不产生文件。
        private void ShotSoon(CoreWebView2 core, int delayMs)
        {
            if (Environment.GetEnvironmentVariable("FUYAO_DEBUG_SHOT") != "1") return;
            System.Windows.Forms.Timer t = new System.Windows.Forms.Timer();
            t.Interval = delayMs;
            t.Tick += delegate
            {
                t.Stop(); t.Dispose();
                try
                {
                    string shot = Path.Combine(ProfileDir, "shot-" + DateTime.Now.ToString("HHmmss") + ".png");
                    FileStream fs = new FileStream(shot, FileMode.Create, FileAccess.Write);
                    core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, fs)
                        .ContinueWith(delegate (Task tk)
                        {
                            try { fs.Dispose(); } catch { }
                            Program.Log("shot " + (tk.IsFaulted ? "failed " + tk.Exception.GetBaseException().Message : "ok " + shot));
                        });
                }
                catch (Exception ex) { Program.Log("shot error: " + ex.Message); }
            };
            t.Start();
        }

        // --min 启动时不能在 OnShown 立刻收托盘：那会儿 WebView2 还在初始化，
        // 隐藏窗口会打断它（实测 E_ABORT，页面从此空白）。改成首次导航完成后收，另有 6 秒兜底。
        private void HideOnStartIfNeeded()
        {
            if (!_startMin) return;
            _startMin = false;
            if (_startHideTimer != null)
            {
                _startHideTimer.Stop();
                _startHideTimer.Dispose();
                _startHideTimer = null;
            }
            HideToTray(false);
        }

        protected override void OnShown(EventArgs e)
        {
            base.OnShown(e);
            // 托盘必须在消息循环已经起来之后再建：在构造函数里建，Shell_NotifyIcon 拿不到有效回调窗口，
            // 图标注册会静默失败（实测构造里建出来的图标在任务栏和溢出区都找不到）。
            if (_tray == null)
            {
                InitTray();
                _wakeTimer = new System.Windows.Forms.Timer();
                _wakeTimer.Interval = 300;
                _wakeTimer.Tick += OnWakeTick;
                _wakeTimer.Start();
            }
            // 开机自启：交给首次导航完成（或 6 秒兜底）再收，这里只管本地状态
            if (_startMin) Program.Log("start-min pending, will hide after first navigation");
        }

        protected override void WndProc(ref Message m)
        {
            if (Program.WM_SHOW != 0 && m.Msg == Program.WM_SHOW)
            {
                ShowFromTray();
                return;
            }
            if (Program.WM_TASKBARCREATED != 0 && m.Msg == Program.WM_TASKBARCREATED)
            {
                ReRegisterTray();
                return;
            }
            base.WndProc(ref m);
        }

        private void ReRegisterTray()
        {
            try
            {
                if (_tray == null) return;
                _tray.Visible = false;
                _tray.Visible = true;
                Program.Log("taskbar recreated, tray re-registered");
            }
            catch (Exception ex) { Program.Log("re-register tray failed: " + ex.Message); }
        }

        private static bool HasArg(string name)
        {
            foreach (string a in Environment.GetCommandLineArgs())
                if (string.Equals(a, name, StringComparison.OrdinalIgnoreCase)) return true;
            return false;
        }

        private static string LocateRoot()
        {
            string dir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\');
            for (int i = 0; i < 4 && dir != null; i++)
            {
                if (File.Exists(Path.Combine(dir, "server.js")) &&
                    File.Exists(Path.Combine(dir, "runtime", "node.exe")))
                    return dir;
                DirectoryInfo p = Directory.GetParent(dir);
                dir = p == null ? null : p.FullName;
            }
            return AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\');
        }

        private int ReadPort()
        {
            try
            {
                string env = Environment.GetEnvironmentVariable("FUYAO_PORT");
                int ep;
                if (!string.IsNullOrEmpty(env) && int.TryParse(env, out ep) && ep > 0 && ep < 65536)
                    return ep;
            }
            catch { }
            try
            {
                string f = Path.Combine(_root, "data", "port.txt");
                if (File.Exists(f))
                {
                    int p;
                    if (int.TryParse(File.ReadAllText(f).Trim(), out p) && p > 0 && p < 65536)
                        return p;
                }
            }
            catch { }
            return 8790;
        }

        private string WindowStateFile
        {
            get
            {
                return Path.Combine(ProfileDir, "desktop-window.txt");
            }
        }

        private string _profileDir;

        private string ProfileDir
        {
            get
            {
                if (_profileDir != null) return _profileDir;
                string port = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "userdata");
                try
                {
                    Directory.CreateDirectory(port);
                    string probe = Path.Combine(port, ".probe");
                    File.WriteAllText(probe, "ok");
                    File.Delete(probe);
                    _profileDir = port;
                    return _profileDir;
                }
                catch { }
                string alt = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "FuyaoHotDesktop");
                Directory.CreateDirectory(alt);
                _profileDir = alt;
                return _profileDir;
            }
        }

        private void RestoreWindowState()
        {
            Rectangle wa = Screen.PrimaryScreen.WorkingArea;
            int dw = (int)(wa.Width * 0.92); if (dw > 1640) dw = 1640;
            int dh = (int)(wa.Height * 0.92); if (dh > 1020) dh = 1020;
            try
            {
                string f = WindowStateFile;
                if (!File.Exists(f)) { Size = new Size(dw, dh); return; }
                string[] a = File.ReadAllText(f).Split(',');
                if (a.Length >= 4)
                {
                    int x = int.Parse(a[0]), y = int.Parse(a[1]), w = int.Parse(a[2]), h = int.Parse(a[3]);
                    if (w >= MinimumSize.Width && h >= MinimumSize.Height && w <= wa.Width && h <= wa.Height)
                    {
                        if (x > wa.Right - 200 || x < wa.Left - 100) x = wa.Left + 60;
                        if (y > wa.Bottom - 150 || y < wa.Top - 50) y = wa.Top + 60;
                        Bounds = new Rectangle(x, y, w, h);
                        if (a.Length >= 5 && a[4] == "1") WindowState = FormWindowState.Maximized;
                        return;
                    }
                }
                Size = new Size(dw, dh);
            }
            catch { Size = new Size(dw, dh); }
        }

        private void SaveWindowState()
        {
            try
            {
                Rectangle b = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
                string max = WindowState == FormWindowState.Maximized ? "1" : "0";
                File.WriteAllText(WindowStateFile, b.X + "," + b.Y + "," + b.Width + "," + b.Height + "," + max);
            }
            catch { }
        }

        protected override async void OnLoad(EventArgs e)
        {
            base.OnLoad(e);

            string udf = Path.Combine(ProfileDir, "webview2");
            try { Directory.CreateDirectory(udf); }
            catch (Exception ex)
            {
                Program.Log("profile dir failed: " + ex);
            }

            CoreWebView2Environment env = null;
            Exception last = null;
            try
            {
                env = await CoreWebView2Environment.CreateAsync(null, udf, null);
            }
            catch (Exception ex) { last = ex; }

            // E_ABORT(0x80004004) 多半是初始化途中窗口被隐藏/改样式导致，重试一次即可自愈
            for (int attempt = 1; env != null && attempt <= 2; attempt++)
            {
                try
                {
                    await _web.EnsureCoreWebView2Async(env);
                    last = null;
                    Program.Log("webview2 ready" + (attempt > 1 ? " (retry " + attempt + ")" : ""));
                    break;
                }
                catch (Exception ex)
                {
                    last = ex;
                    Program.Log("webview2 init attempt " + attempt + " failed: " + ex.Message);
                }

                if (attempt == 1) await Task.Delay(500);
            }

            if (last != null)
            {
                Program.Log("webview2 init failed: " + last);
                ShowFatal("WebView2 运行时初始化失败：\r\n" + last.Message +
                          "\r\n\r\n请安装 Microsoft Edge WebView2 Runtime 后重试。");
                return;
            }

            // --min 启动的 6 秒兜底：导航特别慢时也别一直把窗口挂在屏幕上
            if (_startMin)
            {
                _startHideTimer = new System.Windows.Forms.Timer();
                _startHideTimer.Interval = 6000;
                _startHideTimer.Tick += delegate(object s2, EventArgs e2)
                {
                    Program.Log("start-min fallback timer fired");
                    HideOnStartIfNeeded();
                };
                _startHideTimer.Start();
            }

            CoreWebView2 core = _web.CoreWebView2;
            bool debug = Environment.GetEnvironmentVariable("FUYAO_DEBUG") == "1";
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.AreDevToolsEnabled = debug;
            core.Settings.AreDefaultContextMenusEnabled = debug;
            core.Settings.IsZoomControlEnabled = true;
            core.Settings.AreBrowserAcceleratorKeysEnabled = debug;
            core.Settings.IsPasswordAutosaveEnabled = false;
            core.Settings.IsGeneralAutofillEnabled = false;
            try { _web.AllowExternalDrop = false; }
            catch { }
            Program.Log("debug mode = " + debug);

            core.NewWindowRequested += delegate(object s, CoreWebView2NewWindowRequestedEventArgs a)
            {
                a.Handled = true;
                Uri u;
                if (Uri.TryCreate(a.Uri, UriKind.Absolute, out u) &&
                    (u.Host == "127.0.0.1" || u.Host == "localhost"))
                {
                    _web.Source = u;
                }
                else
                {
                    try { Process.Start(a.Uri); }
                    catch { }
                }
            };

            core.DownloadStarting += delegate(object s, CoreWebView2DownloadStartingEventArgs a)
            {
                a.Handled = true;
                string suggested = a.ResultFilePath;
                try
                {
                    SaveFileDialog dlg = new SaveFileDialog();
                    dlg.FileName = Path.GetFileName(suggested);
                    dlg.InitialDirectory = Path.GetDirectoryName(suggested);
                    dlg.Filter = "所有文件 (*.*)|*.*";
                    if (dlg.ShowDialog(this) != DialogResult.OK)
                    {
                        a.Cancel = true;
                        Program.Log("download cancelled by user");
                        return;
                    }
                    a.ResultFilePath = dlg.FileName;
                    Program.Log("download to " + dlg.FileName);
                }
                catch (Exception ex)
                {
                    Program.Log("download dialog failed: " + ex.Message);
                }

                CoreWebView2DownloadOperation op = a.DownloadOperation;
                op.StateChanged += delegate(object s2, object e2)
                {
                    try
                    {
                        if (op.State == CoreWebView2DownloadState.Completed)
                        {
                            Program.Log("download completed: " + op.ResultFilePath);
                            if (!_closing && !_trayHidden)
                                MessageBox.Show(this, "已保存到：\r\n" + op.ResultFilePath, "下载完成",
                                    MessageBoxButtons.OK, MessageBoxIcon.Information);
                        }
                    }
                    catch { }
                };
            };

            core.ProcessFailed += delegate(object s, CoreWebView2ProcessFailedEventArgs a)
            {
                if (_closing) return;
                Program.Log("process failed: " + a.ProcessFailedKind);
                if (a.ProcessFailedKind == CoreWebView2ProcessFailedKind.BrowserProcessExited)
                {
                    BeginInvoke((MethodInvoker)delegate
                    {
                        _reallyExit = true;
                        try { Process.Start(Application.ExecutablePath); }
                        catch { }
                        Close();
                    });
                    return;
                }
                if (a.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited ||
                    a.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessUnresponsive)
                {
                    BeginInvoke((MethodInvoker)delegate { _web.Reload(); });
                }
            };

            bool ok = await EnsureServerAsync();
            Program.Log("ensure server = " + ok);
            core.NavigationCompleted += OnFirstNavigation;
            if (!ok)
            {
                ShowServerPage();
                StartServerWatch();
                return;
            }

            _web.Source = new Uri("http://127.0.0.1:" + _port + "/dashboard.html");
            Program.Log("navigate done");
        }

        private readonly Stopwatch _boot = Stopwatch.StartNew();
        private bool _firstNav;
        private int _retry;

        private async void OnFirstNavigation(object sender, CoreWebView2NavigationCompletedEventArgs e)
        {
            bool isHttp = _web.Source != null && _web.Source.Scheme == "http";
            if (!_firstNav && isHttp)
            {
                _firstNav = true;
                _boot.Stop();
                Program.Log("navigation completed: " + _boot.ElapsedMilliseconds + "ms ok=" + e.IsSuccess);
                try
                {
                    string js =
                        "JSON.stringify({dcl:Math.round(performance.timing.domContentLoadedEventEnd-performance.timing.navigationStart)," +
                        "load:Math.round(performance.timing.loadEventEnd-performance.timing.navigationStart)," +
                        "fcp:Math.round((performance.getEntriesByName('first-contentful-paint')[0]||{startTime:0}).startTime)," +
                        "req:performance.getEntriesByType('resource').length})";
                    string r = await _web.ExecuteScriptAsync(js);
                    Program.Log("page timing: " + r);
                }
                catch (Exception ex) { Program.Log("timing read failed: " + ex.Message); }

                try
                {
                    long total = Process.GetCurrentProcess().WorkingSet64;
                    int n = 1;
                    StringBuilder sb = new StringBuilder();
                    foreach (CoreWebView2ProcessInfo pi in _web.CoreWebView2.Environment.GetProcessInfos())
                    {
                        try
                        {
                            Process p = Process.GetProcessById(pi.ProcessId);
                            total += p.WorkingSet64;
                            n++;
                            sb.Append(" " + pi.Kind + ":" + (p.WorkingSet64 / 1048576) + "MB");
                        }
                        catch { }
                    }
                    Program.Log("memory: procs=" + n + " total=" + (total / 1048576) + "MB |" + sb);
                }
                catch (Exception ex) { Program.Log("memory read failed: " + ex.Message); }

                // 首次导航完成 = WebView2 已经真实渲染出内容，这时收托盘才安全
                HideOnStartIfNeeded();
            }

            if (e.IsSuccess) { _retry = 0; return; }
            if (_closing) return;
            if (!isHttp) return;
            if (_retry >= 10)
            {
                Program.Log("nav failed permanently: " + e.WebErrorStatus);
                ShowServerPage();
                return;
            }

            _retry++;
            int wait = Math.Min(6000, 700 * _retry);
            Program.Log("nav failed (" + e.WebErrorStatus + "), retry #" + _retry + " in " + wait + "ms");
            await Task.Delay(wait);
            if (_closing) return;
            try { _web.Source = new Uri("http://127.0.0.1:" + _port + "/dashboard.html"); }
            catch { }
        }

        private static bool IsPortOpen(int port)
        {
            TcpClient c = null;
            try
            {
                c = new TcpClient();
                IAsyncResult ar = c.BeginConnect("127.0.0.1", port, null, null);
                if (!ar.AsyncWaitHandle.WaitOne(400)) return false;
                c.EndConnect(ar);
                return true;
            }
            catch { return false; }
            finally { if (c != null) c.Close(); }
        }

        private bool TryStartNode()
        {
            string node = Path.Combine(_root, "runtime", "node.exe");
            string server = Path.Combine(_root, "server.js");
            if (!File.Exists(node) || !File.Exists(server)) return false;
            if (_node != null && !_node.HasExited) return true;
            try
            {
                ProcessStartInfo psi = new ProcessStartInfo(node, "\"" + server + "\"");
                psi.WorkingDirectory = _root;
                psi.UseShellExecute = false;
                psi.CreateNoWindow = true;
                psi.WindowStyle = ProcessWindowStyle.Hidden;
                _node = Process.Start(psi);
                _ownNode = true;
                Program.Log("node started, pid=" + _node.Id);
                return true;
            }
            catch (Exception ex)
            {
                Program.Log("node start failed: " + ex.Message);
                return false;
            }
        }

        private async Task<bool> EnsureServerAsync()
        {
            if (IsPortOpen(_port)) return true;
            if (!string.IsNullOrEmpty(Environment.GetEnvironmentVariable("FUYAO_PORT"))) return false;
            if (!TryStartNode()) return false;

            for (int i = 0; i < 150; i++)
            {
                await Task.Delay(200);
                if (IsPortOpen(_port))
                {
                    await Task.Delay(400);
                    return true;
                }
                if (_node != null && _node.HasExited) return false;
            }
            return false;
        }

        private async void StartServerWatch()
        {
            Program.Log("server watch started");
            for (int i = 0; i < 60 && !_closing; i++)
            {
                await Task.Delay(2000);
                if (_closing) return;
                if (IsPortOpen(_port))
                {
                    Program.Log("server up after " + ((i + 1) * 2) + "s, navigating");
                    try { _web.Source = new Uri("http://127.0.0.1:" + _port + "/dashboard.html"); }
                    catch { }
                    return;
                }
                if (i % 8 == 7) TryStartNode();
            }
            Program.Log("server watch gave up");
        }

        private void ShowFatal(string msg)
        {
            Controls.Clear();
            Label lb = new Label();
            lb.Dock = DockStyle.Fill;
            lb.TextAlign = ContentAlignment.MiddleCenter;
            lb.Font = new Font("Microsoft YaHei UI", 11f);
            lb.ForeColor = Color.FromArgb(90, 60, 50);
            lb.Text = msg;
            Controls.Add(lb);
        }

        private void ShowServerPage()
        {
            string html =
                "<!doctype html><html><head><meta charset='utf-8'><style>" +
                "html,body{height:100%;margin:0;background:#f7ded0;color:#5a3c32;" +
                "font:14px/1.7 'Microsoft YaHei UI',sans-serif;display:flex;align-items:center;justify-content:center}" +
                ".b{max-width:560px;padding:28px 32px;background:#fff8f3;border-radius:14px;" +
                "box-shadow:0 6px 28px rgba(120,80,60,.12)}" +
                "h1{font-size:17px;margin:0 0 10px}p{margin:6px 0;color:#7b5c4f}" +
                "code{background:#f3e2d6;padding:2px 6px;border-radius:5px;font-size:13px}</style></head><body>" +
                "<div class='b'><h1>本地服务未启动</h1>" +
                "<p>端口 <code>" + _port + "</code> 上没有检测到「聚焦」服务。</p>" +
                "<p>请确认 <code>runtime\\node.exe</code> 与 <code>server.js</code> 完整，或双击 <code>restart-fuyao.cmd</code> 后重开本窗口。</p>" +
                "</div></body></html>";
            _web.NavigateToString(html);
        }

        protected override void OnFormClosing(FormClosingEventArgs e)
        {
            // 点 ×、Alt+F4、外部 WM_CLOSE 都只收进托盘，不结束进程。
            // 只有两种情况真退：托盘菜单「退出聚焦」（_reallyExit）、系统关机。
            // 踩过的坑：外部发 WM_CLOSE 时 WinForms 给的 CloseReason 是 TaskManagerClosing（不是 UserClosing），
            // 所以这里不能再排除它，否则「点 × 就退出」的老行为会原样保留。
            if (!_reallyExit && e.CloseReason != CloseReason.WindowsShutDown)
            {
                // 必须先 Cancel 并让出本次消息，再 Hide：
                // 在 FormClosing 处理器里直接 Hide 会让窗体在关闭流程中被判成已关闭，
                // Application.Run 收到 FormClosed 后整个进程就退了（实测踩过）。
                e.Cancel = true;
                Program.Log("close intercepted (reason=" + e.CloseReason + "), hiding to tray");
                BeginInvoke(new Action(delegate { HideToTray(true); }));
                return;
            }
            Program.Log("real close (reason=" + e.CloseReason + ", reallyExit=" + _reallyExit + ")");
            _closing = true;
            SaveWindowState();
            try
            {
                if (_tray != null) { _tray.Visible = false; _tray.Dispose(); _tray = null; }
            }
            catch { }
            try { if (_ownNode && _node != null && !_node.HasExited) _node.Kill(); }
            catch { }
            base.OnFormClosing(e);
        }
    }
}
