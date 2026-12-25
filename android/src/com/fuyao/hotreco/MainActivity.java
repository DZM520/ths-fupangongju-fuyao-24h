package com.fuyao.hotreco;

import android.app.Activity;
import android.app.AlarmManager;
import android.app.AlertDialog;
import android.content.ContentValues;
import android.content.DialogInterface;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.os.Environment;
import android.provider.MediaStore;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.JsResult;
import android.webkit.WebChromeClient;
import android.webkit.ValueCallback;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Calendar;
import java.util.Date;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

/**
 * 手机本地独立版：抓取、存储、定时全在本机，不依赖电脑。
 * 界面复用同一套 HTML（assets/www），通过 Native 桥接读写本地数据。
 */
public class MainActivity extends Activity {

    private WebView web;
    private Store store;

    /* ============ 手机本地原子笔记直连（优先），电脑 8790 代理兜底 ============
       手机自带的原子笔记在本机回环起第三方 HTTP 服务，token 就是设置页里的身份令牌。
       个人自用，令牌直接写进 App；电脑侧笔记库同步不过来时，手机端仍能直连看笔记。 */
    private static final String NOTES_PHONE_TOKEN = "hxHNkimztsr96iPYopR9okdjn-68W_zWnPV-kNp0ot4";
    private static final int[] NOTES_PHONE_PORTS = { 9200, 9201, 9202, 9203, 9204, 9205, 9206, 9207, 9208, 9209, 9210, 9300, 9400, 9500, 9600, 9700 };
    private volatile String notesPhoneBase = null;
    private volatile long notesPhoneBaseAt = 0;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        store = new Store(this);

        FrameLayout root = new FrameLayout(this);
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#0b1220"));

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setBuiltInZoomControls(false);
        s.setAllowFileAccess(true);
        // 复盘工具是 file:// 打开的单页，需要直接跨域访问扶摇开放接口，
        // 否则 fetch 会被 WebView 的 CORS 策略拦掉（页面能开、数据全是空的）
        s.setAllowFileAccessFromFileURLs(true);
        s.setAllowUniversalAccessFromFileURLs(true);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);

        web.addJavascriptInterface(new Bridge(), "Native");
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onJsAlert(WebView view, String url, String message, final JsResult result) {
                new AlertDialog.Builder(MainActivity.this)
                        .setMessage(message)
                        .setPositiveButton("知道了", new DialogInterface.OnClickListener() {
                            @Override
                            public void onClick(DialogInterface d, int w) {
                                result.confirm();
                            }
                        })
                        .setOnCancelListener(new DialogInterface.OnCancelListener() {
                            @Override
                            public void onCancel(DialogInterface d) {
                                result.confirm();
                            }
                        })
                        .show();
                return true;
            }
        });
        // 兜底：任何遗留的绝对根路径 file:///xxx.html 重写到 assets/www/，
        // 避免点导航跳到文件系统根导致 ERR_FILE_NOT_FOUND（真机涨停情绪打不开的根因）
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                if (url != null && url.startsWith("file:///")
                        && !url.startsWith("file:///android_asset/")) {
                    String rel = url.substring("file:///".length());
                    view.loadUrl("file:///android_asset/www/" + rel);
                    return true;
                }
                return false;
            }
        });

        // 复盘工具的「上传壁纸」是 <input type="file">，WebView 默认不处理，
        // 必须自己接 onShowFileChooser，否则安卓端点上传完全没反应。
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb,
                                             FileChooserParams params) {
                if (filePathCallback != null) filePathCallback.onReceiveValue(null);
                filePathCallback = cb;
                try {
                    startActivityForResult(params.createIntent(), REQ_PICK_FILE);
                    return true;
                } catch (Exception e) {
                    filePathCallback = null;
                    return false;
                }
            }
        });

        /* 长按不再弹菜单：菜单统一走右下角「⋯」，看 K 线 / 滚动列表时不会误触 */
        web.setLongClickable(false);
        web.setHapticFeedbackEnabled(false);

        root.addView(web, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        root.addView(buildMenuButton());
        setContentView(root);

        web.loadUrl("file:///android_asset/www/dashboard.html");

        // 定时/补抓初始化放到首屏绘制之后，避免启动时和 WebView 抢主线程
        web.postDelayed(new Runnable() {
            @Override
            public void run() {
                try { CaptureJob.ensure(MainActivity.this); } catch (Exception ignored) {}
                try { AlarmScheduler.scheduleNext(MainActivity.this); } catch (Exception ignored) {}
                try { catchUpIfNeeded(); } catch (Exception ignored) {}
            }
        }, 800);
    }

    private ValueCallback<Uri[]> filePathCallback;
    private static final int REQ_PICK_FILE = 1001;

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQ_PICK_FILE) {
            if (filePathCallback != null) {
                Uri[] results = null;
                if (resultCode == Activity.RESULT_OK && data != null) {
                    if (data.getClipData() != null) {
                        int n = data.getClipData().getItemCount();
                        results = new Uri[n];
                        for (int i = 0; i < n; i++) results[i] = data.getClipData().getItemAt(i).getUri();
                    } else if (data.getData() != null) {
                        results = new Uri[]{ data.getData() };
                    }
                }
                filePathCallback.onReceiveValue(results);
                filePathCallback = null;
            }
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    @Override
    protected void onResume() {
        super.onResume();
        // 每次回到前台都重排一次：部分国产 ROM 会在锁屏清理时把闹钟抹掉
        AlarmScheduler.scheduleNext(this);
    }

    /** 打开 App 时如果当前整点还没记录，补一次（受「自动补抓」开关控制，默认关闭） */
    private void catchUpIfNeeded() {
        if (store.key().isEmpty()) return;
        if (!"1".equals(store.prefs().getString("autoCatchUp", ""))) return;
        final String hk = new SimpleDateFormat("yyyy-MM-dd_HH", Locale.US).format(new Date());
        for (String id : store.ids()) {
            if (id.startsWith(hk)) return;
        }
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    JSONObject rec = Capture.captureOnce(store, "open");
                    toastOnUi("已补抓 " + rec.optString("id"));
                } catch (Exception e) {
                    Capture.lastError = e.getMessage();
                }
            }
        }).start();
    }

    private void toastOnUi(final String msg) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                Toast.makeText(MainActivity.this, msg, Toast.LENGTH_SHORT).show();
            }
        });
    }

    /** 右下角悬浮菜单按钮：长按有时候会被页面吃掉，这个更稳 */
    private View buildMenuButton() {
        TextView tv = new TextView(this);
        tv.setText("⋯");
        tv.setTextSize(20);
        tv.setTextColor(Color.parseColor("#cfe0f4"));
        tv.setGravity(Gravity.CENTER);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.parseColor("#CC16233A"));
        bg.setCornerRadius(dp(22));
        tv.setBackground(bg);
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(dp(40), dp(40));
        lp.gravity = Gravity.BOTTOM | Gravity.END;
        lp.setMargins(0, 0, dp(10), dp(14));
        tv.setLayoutParams(lp);
        tv.setAlpha(0.55f);
        tv.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                showMenu();
            }
        });
        return tv;
    }

    private int dp(int v) {
        return (int) (v * getResources().getDisplayMetrics().density + 0.5f);
    }

    private void showMenu() {
        final String[] items = new String[]{"刷新页面", "立即抓取一次", "与电脑同步（Wi-Fi）", "USB 同步（数据线）", "关于"};
        new AlertDialog.Builder(this)
                .setTitle("菜单")
                .setItems(items, new DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(DialogInterface dialog, int which) {
                        if (which == 0) {
                            web.reload();
                        } else if (which == 1) {
                            captureNow();
                        } else if (which == 2) {
                            syncWithPc();
                        } else if (which == 3) {
                            syncViaUsb();
                        } else {
                            showAbout();
                        }
                    }
                })
                .show();
    }

    /** USB 同步：数据线连电脑，不依赖 Wi-Fi（校园网客户端隔离时最稳） */
    private void syncViaUsb() {
        new AlertDialog.Builder(this)
                .setTitle("USB 同步")
                .setMessage("① 用数据线把手机连到电脑\n" +
                        "② 手机下拉通知栏，点「USB 网络共享」（或 设置 → 个人热点 → USB 网络共享）\n" +
                        "③ 点下面「开始同步」，会自动找到电脑\n\n" +
                        "（如果电脑装了 adb 并在电脑看板点过「一键配置 adb 转发」，第②步可跳过，直接走数据线。）")
                .setPositiveButton("开始同步", new DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(DialogInterface d, int w) {
                        runUsbSync();
                    }
                })
                .setNegativeButton("取消", null)
                .show();
    }

    private void runUsbSync() {
        toastOnUi("USB 同步：查找电脑…");
        new Thread(new Runnable() {
            @Override
            public void run() {
                /* ① adb reverse：手机 127.0.0.1:8790 就是电脑 */
                String base = probePc("http://127.0.0.1:8790", 600, 900);
                /* ② USB 网络共享：电脑在 192.168.42.x，先听 UDP 广播 */
                if (base == null) base = probeAny(PcDiscovery.findBases(1800), 800);
                /* ③ 再扫一遍 USB 共享网段（RNDIS 基本固定 192.168.42.x） */
                if (base == null) {
                    final ExecutorService pool = Executors.newFixedThreadPool(32);
                    List<Future<String>> tasks = new ArrayList<>();
                    for (int i = 2; i <= 254; i++) {
                        final String host = "192.168.42." + i;
                        tasks.add(pool.submit(new Callable<String>() {
                            @Override
                            public String call() {
                                return probePc("http://" + host + ":8790", 400, 600);
                            }
                        }));
                    }
                    try {
                        for (Future<String> f : tasks) {
                            String r = f.get();
                            if (r != null) { base = r; break; }
                        }
                    } catch (Exception ignored) {
                    }
                    pool.shutdownNow();
                }
                /* ④ 有些手机 USB 共享不是 192.168.42.x：再走一遍通用发现（含本机所有网段） */
                if (base == null) base = discoverPc();
                final String found = base;
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        if (found != null) {
                            /* 回环地址不落盘：它是当前这根线临时映射出来的，拔线即失效，
                               写进 pcBase 会把 Wi-Fi 地址覆盖掉 */
                            if (!found.contains("127.0.0.1") && !found.contains("localhost")) {
                                store.prefs().edit().putString("pcBase", found).apply();
                            }
                            toastOnUi("已连上电脑：" + found);
                            runSync(found);
                        } else {
                            new AlertDialog.Builder(MainActivity.this)
                                    .setTitle("USB 没连上电脑")
                                    .setMessage("检查：\n· 数据线是数据线（不是只能充电的线）\n· 手机已开「USB 网络共享」\n· 电脑端服务在跑（浏览器打开 http://127.0.0.1:8790 能开）\n· 手机通知栏的 USB 选项里，别选「仅充电」\n\n实在不行：用手机热点让电脑连，再点「与电脑同步」。")
                                    .setPositiveButton("知道了", null)
                                    .show();
                        }
                    }
                });
            }
        }).start();
    }

    /** 与电脑端双向同步：按 id 取并集，谁缺补谁 */
    private void syncWithPc() {
        final EditText input = new EditText(this);
        input.setInputType(android.text.InputType.TYPE_TEXT_VARIATION_URI);
        String saved = store.prefs().getString("pcBase", "");
        // 旧版本写死过内网 IP / 用户可能填了 127.0.0.1（手机上指自己），一律清空重新引导
        if (saved.contains("127.0.0.1") || saved.contains("localhost") || saved.contains("10.5.160.206")) saved = "";
        input.setText(saved);
        input.setHint("正在自动查找电脑…或手动填 http://IP:8790");
        input.setSelection(input.getText().length());

        final AlertDialog[] dlgHolder = new AlertDialog[1];
        AlertDialog dlg = new AlertDialog.Builder(this)
                .setTitle("与电脑同步")
                .setMessage("只用手机、没有电脑：直接点「云端同步」从公网追数据。\n想和电脑互传：确保电脑开着且同一网络，会自动找到；找不到才需手动填电脑的 IP（不能填 127.0.0.1）。\n\nWi-Fi 连不上（校园网/公司网隔离）？退回菜单用「USB 同步（数据线）」。")
                .setView(input)
                .setPositiveButton("开始同步", new DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(DialogInterface d, int w) {
                        String base = input.getText().toString().trim();
                        if (base.contains("127.0.0.1") || base.contains("localhost")) {
                            toastOnUi("127.0.0.1 是手机自己，已改用云端同步");
                            callJs("runCloudSync", "");
                            return;
                        }
                        // 空地址 / 只有提示语没扫到电脑：先在后台自动找一遍，找到就直接同步，找不到才走云端
                        if (base.isEmpty() || base.startsWith("http://电脑") || base.startsWith("正在")) {
                            autoSyncOrCloud();
                            return;
                        }
                        if (!base.startsWith("http")) base = "http://" + base;
                        if (!base.contains(":8790")) base = base + ":8790";
                        store.prefs().edit().putString("pcBase", base).apply();
                        runSync(base);
                    }
                })
                .setNeutralButton("云端同步", new DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(DialogInterface d, int w) {
                        callJs("runCloudSync", "");
                    }
                })
                .setNegativeButton("取消", null)
                .show();
        dlgHolder[0] = dlg;
        autoDiscover(input);
    }

    /** 没填地址时：后台自动发现 → 找到就 PC 同步，找不到退回云端 */
    private void autoSyncOrCloud() {
        toastOnUi("正在查找电脑…");
        new Thread(new Runnable() {
            @Override
            public void run() {
                final String found = discoverPc();
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        if (found != null) {
                            runSync(found);
                        } else {
                            toastOnUi("没找到电脑，已改用云端同步（走公网）");
                            callJs("runCloudSync", "");
                        }
                    }
                });
            }
        }).start();
    }

    /** 后台扫描同网段 8790，找到 Fuyao247 就回填输入框 */
    private void autoDiscover(final EditText input) {
        input.setHint("正在扫描同一网络的电脑…");
        new Thread(new Runnable() {
            @Override
            public void run() {
                final String found = discoverPc();
                runOnUiThread(new Runnable() {
                    @Override
                    public void run() {
                        if (found != null) {
                            input.setText(found);
                            input.setSelection(found.length());
                            input.setHint("已自动找到电脑：" + found);
                            toastOnUi("已找到电脑 " + found);
                        } else {
                            input.setHint("没找到电脑，手动填 http://IP:8790 或改用云端同步");
                            toastOnUi("同一网络没找到电脑，可改用云端同步");
                        }
                    }
                });
            }
        }).start();
    }

    /** 探测一个地址是不是本机 Fuyao247 服务（返回可访问 base 或 null） */
    private String probePc(String base) {
        return probePc(base, 900, 1500);
    }

    private String probePc(String base, int connectMs, int readMs) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(base + "/api/ping").openConnection();
            c.setConnectTimeout(connectMs);
            c.setReadTimeout(readMs);
            c.setRequestMethod("GET");
            if (c.getResponseCode() == 200) {
                InputStream is = c.getInputStream();
                byte[] buf = new byte[1024];
                int n = is.read(buf);
                is.close();
                String s = new String(buf, 0, Math.max(n, 0), "UTF-8");
                if (s.contains("fuyao247") || s.contains("\"ok\"")) return base;
            }
        } catch (Exception ignored) {
        } finally {
            if (c != null) c.disconnect();
        }
        return null;
    }

    /** 并发探测一组候选地址，谁先回就用谁（避免一个个等超时） */
    private String probeAny(List<String> bases, int connectMs) {
        if (bases == null || bases.isEmpty()) return null;
        final ExecutorService pool = Executors.newFixedThreadPool(Math.min(8, bases.size()));
        List<Future<String>> fs = new ArrayList<>();
        for (final String b : bases) {
            fs.add(pool.submit(new Callable<String>() {
                @Override
                public String call() {
                    return probePc(b, connectMs, connectMs + 400);
                }
            }));
        }
        String hit = null;
        try {
            for (Future<String> f : fs) {
                String r = f.get();
                if (r != null) { hit = r; break; }
            }
        } catch (Exception ignored) {
        }
        pool.shutdownNow();
        return hit;
    }

    /** 扫描候选网段的 8790 端口，返回首个可用服务地址 */
    private String discoverPc() {
        // ⓪ 数据线优先：电脑做过 adb reverse 时，127.0.0.1:8790 就是电脑
        //    但绝不把回环地址写进 pcBase：写进去会把之前记住的 Wi-Fi 地址冲掉，
        //    一拔线就拿着 127.0.0.1 到处找不到电脑（这就是「拔线就读不了」的根因之一）
        String usb = probePc("http://127.0.0.1:8790", 700, 1200);
        if (usb != null) return usb;

        // ① 先验证上次保存的地址（电脑 IP 可能没变，秒回）
        String saved = store.prefs().getString("pcBase", "");
        if (!saved.isEmpty() && !saved.contains("127.0.0.1") && !saved.contains("localhost")) {
            String b = saved;
            if (!b.startsWith("http")) b = "http://" + b;
            while (b.endsWith("/")) b = b.substring(0, b.length() - 1);
            if (!b.contains(":8790")) b = b + ":8790";
            String hit = probePc(b, 600, 900);
            if (hit != null) return hit;
        }

        // ② UDP 自动发现：电脑每 4 秒广播一次，手机听广播或主动探测都行，1~2 秒出结果
        String byUdp = probeAny(PcDiscovery.findBases(2200), 800);
        if (byUdp != null) {
            store.prefs().edit().putString("pcBase", byUdp).apply();
            return byUdp;
        }

        // ③ 兜底才扫网段：短超时（400ms）、并发 64、命中即停，避免老版本扫几分钟
        List<String> prefixes = localSubnets();
        if (prefixes.isEmpty()) return null;
        final ExecutorService pool = Executors.newFixedThreadPool(64);
        List<Future<String>> tasks = new ArrayList<>();
        for (final String prefix : prefixes) {
            for (int i = 1; i <= 254; i++) {
                final String host = prefix + i;
                tasks.add(pool.submit(new Callable<String>() {
                    @Override
                    public String call() {
                        return probePc("http://" + host + ":8790", 400, 600);
                    }
                }));
            }
        }
        String result = null;
        try {
            for (Future<String> f : tasks) {
                String r = f.get();
                if (r != null) { result = r; break; }
            }
        } catch (Exception ignored) {
        }
        pool.shutdownNow();
        if (result != null) store.prefs().edit().putString("pcBase", result).apply();
        return result;
    }

    /** 取手机所有可用网卡的 /24 网段前缀（去重） */
    private List<String> localSubnets() {
        List<String> out = new ArrayList<>();
        try {
            java.util.Enumeration<java.net.NetworkInterface> nis =
                    java.net.NetworkInterface.getNetworkInterfaces();
            while (nis.hasMoreElements()) {
                java.net.NetworkInterface ni = nis.nextElement();
                if (!ni.isUp() || ni.isLoopback() || ni.isVirtual()) continue;
                java.util.Enumeration<InetAddress> addrs = ni.getInetAddresses();
                while (addrs.hasMoreElements()) {
                    InetAddress a = addrs.nextElement();
                    if (a instanceof java.net.Inet4Address && !a.isLoopbackAddress()
                            && !a.isLinkLocalAddress()) {
                        String[] p = a.getHostAddress().split("\\.");
                        if (p.length == 4) {
                            String prefix = p[0] + "." + p[1] + "." + p[2] + ".";
                            if (!out.contains(prefix)) out.add(prefix);
                        }
                    }
                }
            }
        } catch (Exception ignored) {
        }
        return out;
    }

    private void runSync(final String baseIn) {
        toastOnUi("同步中…");
        new Thread(new Runnable() {
            @Override
            public void run() {
                String base = baseIn;
                try {
                    Sync.Result res;
                    try {
                        res = Sync.run(store, base);
                    } catch (Exception first) {
                        /* 地址失效（电脑换了 IP / DHCP 重新分配）：自动重新发现一次再重试 */
                        String again = discoverPc();
                        if (again == null || again.equals(base)) throw first;
                        base = again;
                        store.prefs().edit().putString("pcBase", base).apply();
                        res = Sync.run(store, base);
                    }
                    final Sync.Result r = res;
                    toastOnUi("同步完成：拉取 " + r.pulled + " 条，补全 " + r.enriched + " 条，推送 " + r.pushed
                            + " 条，现有 " + r.localTotal + " 条"
                            + (r.failPull > 0 ? "，拉取失败 " + r.failPull + " 条" : ""));
                    if (r.failPull > 0) {
                        runOnUiThread(new Runnable() {
                            @Override
                            public void run() {
                                new AlertDialog.Builder(MainActivity.this)
                                        .setTitle("部分记录没拉到")
                                        .setMessage(r.errors
                                                + "\n\n检查：电脑服务是否在跑、手机电脑是否同一 Wi-Fi、地址是否为当前电脑 IP。")
                                        .setPositiveButton("知道了", null)
                                        .show();
                            }
                        });
                    }
                    runOnUiThread(new Runnable() {
                        @Override
                        public void run() {
                            web.reload();
                        }
                    });
                } catch (Exception e) {
                    final String m = e.getMessage() == null ? "同步失败" : e.getMessage();
                    toastOnUi("同步失败：" + m);
                    runOnUiThread(new Runnable() {
                        @Override
                        public void run() {
                            new AlertDialog.Builder(MainActivity.this)
                                    .setTitle("同步失败")
                                    .setMessage(m + "\n\n检查：\n· 电脑开着且服务在跑\n· 手机电脑同一 Wi-Fi\n· 地址填电脑的局域网 IP（不是 127.0.0.1）\n· 电脑 IP 换网络后会变，重新到电脑看板查二维码\n\n连不上电脑也能追数据：点「改用云端同步」走公网补齐。")
                                    .setPositiveButton("改用云端同步", new DialogInterface.OnClickListener() {
                                        @Override
                                        public void onClick(DialogInterface dd, int which) {
                                            callJs("runCloudSync", "");
                                        }
                                    })
                                    .setNegativeButton("知道了", null)
                                    .show();
                        }
                    });
                }
            }
        }).start();
    }

    private void showAbout() {
        String[] ids = store.ids();
        String last = ids.length > 0 ? ids[0] : "—";
        String ver = "?";
        try {
            ver = getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (Exception ignored) {}
        String msg = "版本：v" + ver + "\n"
                + "本机存储：" + ids.length + " 条记录\n"
                + "最新：" + last + "\n"
                + "占用：" + (store.totalSize() / 1024) + " KB\n"
                + "定时：每小时自动抓一次（重启后仍有效）\n\n"
                + "右下角「⋯」可再次打开此菜单。";
        new AlertDialog.Builder(this)
                .setTitle("热榜记录 · 本地版 v" + ver)
                .setMessage(msg)
                .setPositiveButton("知道了", null)
                .show();
    }

    private void captureNow() {
        if (store.key().isEmpty()) {
            toastOnUi("先填 API Key（首页那个输入框）");
            return;
        }
        toastOnUi("抓取中…");
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    JSONObject rec = Capture.captureOnce(store, "manual");
                    toastOnUi("成功：" + rec.optString("id") + "（" + rec.optInt("count") + " 只）");
                    runOnUiThread(new Runnable() {
                        @Override
                        public void run() {
                            web.reload();
                        }
                    });
                } catch (Exception e) {
                    final String m = e.getMessage() == null ? "抓取失败" : e.getMessage();
                    Capture.lastError = m;
                    toastOnUi("失败：" + m);
                }
            }
        }).start();
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            web.setVisibility(View.GONE);
            web.destroy();
        }
        super.onDestroy();
    }

    /** 暴露给网页的接口 */
    class Bridge {

        /** 原生读取设备全部已安装字体名（含第三方），返回 JSON 数组字符串 */
        @JavascriptInterface
        public String getFonts() {
            java.util.Set<String> names = new java.util.TreeSet<>();
            String[] dirs = {
                "/system/fonts", "/system/font", "/vendor/fonts", "/product/fonts",
                "/data/fonts", "/system/framework", "/sdcard/fonts"
            };
            for (String d : dirs) {
                try {
                    java.io.File dir = new java.io.File(d);
                    java.io.File[] files = dir.listFiles();
                    if (files == null) continue;
                    for (java.io.File f : files) {
                        String n = f.getName();
                        int i = n.lastIndexOf('.');
                        if (i <= 0) continue;
                        String ext = n.substring(i + 1).toLowerCase(java.util.Locale.ROOT);
                        if (!ext.equals("ttf") && !ext.equals("otf") && !ext.equals("ttc")) continue;
                        String fam = n.substring(0, i)
                                .replaceAll("(?i)[-_]?(regular|bold|italic|bolditalic|light|medium|semibold|black|thin|condensed)$", "")
                                .replaceAll("(?i)[-_]variablefont.*$", "")
                                .trim();
                        if (fam.length() > 0 && !fam.matches("[0-9.]+")) names.add(fam);
                    }
                } catch (Exception ignored) {}
            }
            String[] extras = {
                "Roboto", "Noto Sans CJK SC", "Noto Serif CJK SC", "Source Han Sans SC",
                "思源黑体", "思源宋体", "Droid Sans Fallback", "Droid Sans", "Droid Serif",
                "sans-serif", "serif", "monospace", "系统默认"
            };
            for (String e : extras) names.add(e);
            try {
                org.json.JSONArray arr = new org.json.JSONArray();
                for (String n : names) arr.put(n);
                return arr.toString();
            } catch (Exception e) {
                return "[]";
            }
        }

        @JavascriptInterface
        public String key() {
            return store.key();
        }

        @JavascriptInterface
        public String keyHint() {
            return store.keyHint();
        }

        @JavascriptInterface
        public void setKey(String k) {
            store.setKey(k);
        }

        @JavascriptInterface
        public String ids() {
            return new JSONArray(Arrays.asList(store.ids())).toString();
        }

        @JavascriptInterface
        public String recordsMeta(int limit) {
            return store.recordsMetaJson(limit);
        }

        @JavascriptInterface
        public String record(String id) {
            String s = store.read(id);
            return s == null ? "" : s;
        }

        @JavascriptInterface
        public String stats() {
            JSONObject o = new JSONObject();
            try {
                String[] ids = store.ids();
                Set<String> hours = new HashSet<>();
                for (String id : ids) if (id.length() >= 13) hours.add(id.substring(0, 13));
                o.put("total", ids.length);
                o.put("hours", hours.size());
                o.put("lastId", ids.length > 0 ? ids[0] : "");
                o.put("configured", !store.key().isEmpty());
                o.put("keyHint", store.keyHint());
                o.put("lastError", Capture.lastError == null ? JSONObject.NULL : Capture.lastError);
                o.put("sizeKb", store.totalSize() / 1024);
                o.put("nextCaptureLocal", nextHour());
            } catch (Exception ignored) {
            }
            return o.toString();
        }

        /** 整点定时诊断：闹钟有没有响、下次几点、抓取结果、系统限制状态 */
        @JavascriptInterface
        public String diag() {
            JSONObject o = new JSONObject();
            try {
                android.content.SharedPreferences d = AlarmScheduler.diag(MainActivity.this);
                long next = d.getLong("nextAt", 0);
                o.put("nextAt", next > 0
                        ? new SimpleDateFormat("yyyy-MM-dd HH:00", Locale.US).format(new Date(next)) : "");
                o.put("lastFired", d.getString("lastFired", ""));
                o.put("lastDone", d.getString("lastDone", ""));
                o.put("lastResult", d.getString("lastResult", ""));
                o.put("fireCount", d.getInt("fireCount", 0));
                o.put("keySet", !store.key().isEmpty());
                o.put("records", store.ids().length);

                boolean exactOk = true;
                if (Build.VERSION.SDK_INT >= 31) {
                    AlarmManager am = (AlarmManager) getSystemService(ALARM_SERVICE);
                    exactOk = am != null && am.canScheduleExactAlarms();
                }
                o.put("exactAlarm", exactOk);

                boolean battOk = true;
                if (Build.VERSION.SDK_INT >= 23) {
                    PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
                    battOk = pm != null && pm.isIgnoringBatteryOptimizations(getPackageName());
                }
                o.put("batteryIgnored", battOk);
                o.put("sdk", Build.VERSION.SDK_INT);
            } catch (Exception ignored) {
            }
            return o.toString();
        }

        /** 一键打开系统后台限制设置：先电池优化白名单，再精确闹钟/应用详情 */
        @JavascriptInterface
        public void fixBackground() {
            // @JavascriptInterface 运行在 WebView 的 JavaBridge 线程，startActivity 必须切回 UI 线程
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    openSettingsStepByStep();
                }
            });
        }

        private void openSettingsStepByStep() {
            // ① 电池优化白名单（最关键：国产 ROM 不开这个会直接冻结定时抓取）
            try {
                if (Build.VERSION.SDK_INT >= 23) {
                    PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
                    if (pm != null && !pm.isIgnoringBatteryOptimizations(getPackageName())) {
                        Intent i = new Intent(android.provider.Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
                        i.setData(Uri.parse("package:" + getPackageName()));
                        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(i);
                        return;
                    }
                }
            } catch (Exception ignored) {}

            // ② 精确闹钟权限（Android 12+）
            try {
                if (Build.VERSION.SDK_INT >= 31) {
                    AlarmManager am = (AlarmManager) getSystemService(ALARM_SERVICE);
                    if (am != null && !am.canScheduleExactAlarms()) {
                        Intent i = new Intent(android.provider.Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM);
                        i.setData(Uri.parse("package:" + getPackageName()));
                        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(i);
                        return;
                    }
                }
            } catch (Exception ignored) {}

            // ③ 兜底：应用详情页（可手动开自启动 / 允许后台运行）
            try {
                Intent i = new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                i.setData(Uri.parse("package:" + getPackageName()));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(i);
            } catch (Exception ignored) {}
        }

        /** 诊断页「立即测试一次」 */
        @JavascriptInterface
        public void testHourly() {
            new Thread(new Runnable() {
                @Override
                public void run() {
                    AlarmReceiver.simulate(MainActivity.this);
                }
            }, "fuyao-test-hourly").start();
        }

        @JavascriptInterface
        public void captureAsync() {
            new Thread(new Runnable() {
                @Override
                public void run() {
                    String json;
                    try {
                        JSONObject rec = Capture.captureOnce(store, "manual");
                        JSONObject r = new JSONObject();
                        r.put("ok", true);
                        r.put("id", rec.optString("id"));
                        r.put("count", rec.optInt("count"));
                        json = r.toString();
                    } catch (Exception e) {
                        JSONObject r = new JSONObject();
                        try {
                            r.put("ok", false);
                            r.put("error", e.getMessage() == null ? "抓取失败" : e.getMessage());
                        } catch (Exception ignored) {
                        }
                        Capture.lastError = e.getMessage();
                        json = r.toString();
                    }
                    callJs("__nativeCapture", json);
                }
            }).start();
        }

        @JavascriptInterface
        public void validateAsync(final String k) {
            new Thread(new Runnable() {
                @Override
                public void run() {
                    String json;
                    try {
                        Capture.validateKey(k);
                        store.setKey(k);
                        JSONObject r = new JSONObject();
                        r.put("ok", true);
                        r.put("keyHint", store.keyHint());
                        json = r.toString();
                    } catch (Exception e) {
                        JSONObject r = new JSONObject();
                        try {
                            r.put("ok", false);
                            r.put("error", e.getMessage() == null ? "校验失败" : e.getMessage());
                        } catch (Exception ignored) {
                        }
                        json = r.toString();
                    }
                    callJs("__nativeKey", json);
                }
            }).start();
        }

        @JavascriptInterface
        public String saveText(String name, String content) {
            return saveToDownloads(name, content);
        }

        /** ☁ 云端同步：从公开数据源补齐记录，不依赖电脑开机或同一 Wi-Fi */
        @JavascriptInterface
        public void cloudSync() {
            CloudSync.start(store);
        }

        @JavascriptInterface
        public String cloudSyncStatus() {
            return CloudSync.status();
        }

        /** 从设置面板直接唤起「与电脑同步」对话框（原来只藏在长按菜单里） */
        @JavascriptInterface
        public void syncPc() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    MainActivity.this.syncWithPc();
                }
            });
        }

        /** 通用配置读写（pcBase / apkUrl 等） */
        @JavascriptInterface
        public String pref(String k) {
            return store.prefs().getString(k, "");
        }

        @JavascriptInterface
        public void setPref(String k, String v) {
            if (k == null || k.isEmpty()) return;
            store.prefs().edit().putString(k, v == null ? "" : v.trim()).apply();
        }

        /** 复盘预案 → 电脑 8790 的原子笔记代理（Token 留在电脑，不落手机） */
        @JavascriptInterface
        public void notesSaveAsync(final String callbackId, final String title,
                                   final String content, final String folder) {
            new Thread(new Runnable() {
                @Override
                public void run() {
                    JSONObject out = new JSONObject();
                    try {
                        JSONObject body = new JSONObject();
                        body.put("title", title == null ? "" : title);
                        body.put("content", content == null ? "" : content);
                        body.put("folder", (folder == null || folder.isEmpty()) ? "复盘预案" : folder);

                        // 优先直连手机本地原子笔记；不通再走电脑代理
                        String phoneBase = phoneNotesBase();
                        if (phoneBase != null) {
                            try {
                                String raw = phoneHttp(phoneBase, "POST", "/third-party/notes", body.toString());
                                JSONObject pv = new JSONObject(raw);
                                out.put("_id", callbackId == null ? "" : callbackId);
                                out.put("ok", true);
                                JSONObject pnote = pv.optJSONObject("data");
                                if (pnote != null) out.put("note", pnote);
                                callJs("__nativeNoteSaved", out.toString());
                                return;
                            } catch (Exception pe) { /* 回落电脑代理 */ }
                        }

                        String base = pcBaseForNotes();
                        if (base == null || base.isEmpty()) {
                            throw new Exception("未连接电脑：手机和电脑连同一个 Wi-Fi 时会自动找；也可以先用数据线同步一次");
                        }

                        String json;
                        try {
                            json = postNotesJson(base, body.toString());
                        } catch (Exception first) {
                            // 旧地址失效（换了 Wi-Fi / USB 没 reverse）时重新发现一次
                            String again = discoverPc();
                            if (again == null || again.isEmpty() || again.equals(base)) throw first;
                            json = postNotesJson(again, body.toString());
                        }

                        JSONObject r = new JSONObject(json);
                        out.put("_id", callbackId == null ? "" : callbackId);
                        out.put("ok", r.optBoolean("ok", false));
                        JSONObject note = r.optJSONObject("note");
                        if (note != null) out.put("note", note);
                        if (r.has("error")) out.put("error", r.optString("error"));
                    } catch (Exception e) {
                        try {
                            out.put("_id", callbackId == null ? "" : callbackId);
                            out.put("ok", false);
                            out.put("error", e.getMessage() == null ? "保存失败" : e.getMessage());
                        } catch (Exception ignored) {}
                    }
                    callJs("__nativeNoteSaved", out.toString());
                }
            }, "fuyao-notes-save").start();
        }

        /** 笔记列表/正文读取：手机只发请求，Token 仍在电脑端 */
        /* 取笔记用的电脑地址：pcBase 里如果是回环地址，说明上一轮是数据线连的，
           拔线后它必然连不上；这时不能死守它，直接重新发现（先试回环、再找同一 Wi-Fi 的电脑） */
        private String pcBaseForNotes() {
            String b = store.prefs().getString("pcBase", "");
            if (b == null) b = "";
            b = b.trim();
            if (b.isEmpty() || b.contains("127.0.0.1") || b.contains("localhost")) {
                String found = discoverPc();
                if (found != null && !found.isEmpty()) b = found;
            }
            return b;
        }

        /* ===== 笔记离线缓存：联过一次电脑后，拔掉数据线也能看 =====
           缓存写在 filesDir 根下，与 records 目录分开；列表一份，每篇正文各一份。 */
        private void noteCachePut(String path, String json) {
            try {
                if (json == null || json.isEmpty()) return;
                JSONObject o = new JSONObject(json);
                if (o.has("ok") && !o.optBoolean("ok")) return;
                if (path.startsWith("/api/notes/list")) {
                    store.writeText("notes-cache-list.json", json);
                } else {
                    String id = noteIdFromPath(path);
                    if (!id.isEmpty()) {
                        store.writeText("notes-cache-" + id.replaceAll("[^0-9A-Za-z_-]", "_") + ".json", json);
                    }
                }
            } catch (Exception ignored) {}
        }

        private String noteCacheGet(String path) {
            try {
                if (path == null || path.isEmpty()) return null;
                String s;
                if (path.startsWith("/api/notes/list")) {
                    s = store.readText("notes-cache-list.json");
                } else {
                    String id = noteIdFromPath(path);
                    s = id.isEmpty() ? "" : store.readText("notes-cache-" + id.replaceAll("[^0-9A-Za-z_-]", "_") + ".json");
                }
                return (s == null || s.isEmpty()) ? null : s;
            } catch (Exception e) {
                return null;
            }
        }

        private String noteIdFromPath(String path) {
            try {
                int qi = path.indexOf('?');
                if (qi < 0) return "";
                for (String kv : path.substring(qi + 1).split("&")) {
                    if (kv.startsWith("id=")) {
                        return java.net.URLDecoder.decode(kv.substring(3), "UTF-8");
                    }
                }
            } catch (Exception ignored) {}
            return "";
        }

        @JavascriptInterface
        public void notesGetAsync(final String callbackId, final String pathAndQuery) {
            new Thread(new Runnable() {
                @Override
                public void run() {
                    JSONObject out = new JSONObject();
                    JSONObject phoneEmpty = null;
                    String phoneErr = null;
                    try {
                        String path = (pathAndQuery == null) ? "" : pathAndQuery.trim();
                        if (!path.startsWith("/api/notes/")) throw new Exception("笔记接口地址不合法");

                        // 优先直连手机本地原子笔记；不通再走电脑 8790 代理
                        String phoneBase = phoneNotesBase();
                        if (phoneBase != null) {
                            try {
                                JSONObject phoneOut;
                                if (path.startsWith("/api/notes/list")) {
                                    String limit = "100";
                                    int qi = path.indexOf('?');
                                    if (qi >= 0) {
                                        java.util.regex.Matcher m = java.util.regex.Pattern.compile("[?&]limit=([0-9]+)").matcher(path);
                                        if (m.find()) limit = m.group(1);
                                    }
                                    // 接口路径在各版本上不完全一致，按 3 种常见写法依次试
                                    String[] cands = new String[] {
                                        "/third-party/notes?limit=" + limit + "&page=1",
                                        "/third-party/notes/list?limit=" + limit + "&page=1",
                                        "/third-party/note/list?limit=" + limit + "&page=1"
                                    };
                                    phoneOut = null;
                                    Exception lastErr = null;
                                    for (String cp : cands) {
                                        try {
                                            JSONObject t = phoneTranslateList(phoneHttp(phoneBase, "GET", cp, null));
                                            JSONArray tl = t.optJSONArray("notes");
                                            if (tl != null && tl.length() > 0) { phoneOut = t; break; }
                                            if (phoneOut == null) phoneOut = t;
                                        } catch (Exception ce) { lastErr = ce; }
                                    }
                                    if (phoneOut == null) throw (lastErr != null ? lastErr : new Exception("列表接口无响应"));
                                    // 手机服务在、但一条都没返回：多半是接口结构变了，交给电脑端兜底
                                    JSONArray nl = phoneOut.optJSONArray("notes");
                                    if (nl == null || nl.length() == 0) {
                                        phoneEmpty = phoneOut;
                                        throw new Exception("phone-empty");
                                    }
                                } else {
                                    String id = "";
                                    int qi = path.indexOf('?');
                                    String qs = qi >= 0 ? path.substring(qi + 1) : "";
                                    for (String kv : qs.split("&")) {
                                        if (kv.startsWith("id=")) id = java.net.URLDecoder.decode(kv.substring(3), "UTF-8");
                                    }
                                    String eid = java.net.URLEncoder.encode(id, "UTF-8");
                                    String[] rcands = new String[] { "/third-party/notes/" + eid, "/third-party/note/" + eid, "/third-party/notes/detail?id=" + eid };
                                    phoneOut = null;
                                    Exception rerr = null;
                                    for (String rp : rcands) {
                                        try { phoneOut = phoneTranslateRead(phoneHttp(phoneBase, "GET", rp, null)); break; }
                                        catch (Exception ce) { rerr = ce; }
                                    }
                                    if (phoneOut == null) throw (rerr != null ? rerr : new Exception("详情接口无响应"));
                                }
                                phoneOut.put("_id", callbackId == null ? "" : callbackId);
                                noteCachePut(path, phoneOut.toString());
                                callJs("__nativeNotesJson", phoneOut.toString());
                                return;
                            } catch (Exception pe) {
                                String pm = pe.getMessage() == null ? "无响应" : pe.getMessage();
                                if (pm.indexOf("401") >= 0) pm = "令牌无效或过期（HTTP 401），在笔记本机诊断页粘贴新令牌";
                                else if (pm.indexOf("403") >= 0) pm = "服务拒绝访问（HTTP 403）";
                                else if (pm.indexOf("404") >= 0) pm = "接口路径不对（HTTP 404）";
                                phoneErr = "手机笔记：" + pm; /* 手机本地服务不通，回落电脑代理 */
                            }
                        }

                        String base = pcBaseForNotes();
                        if (base == null || base.isEmpty()) {
                            throw new Exception("未连接电脑：手机和电脑连同一个 Wi-Fi 时会自动找；也可以先用数据线同步一次");
                        }

                        String json;
                        try {
                            json = getNotesJson(base, path);
                        } catch (Exception first) {
                            String again = discoverPc();
                            if (again == null || again.isEmpty() || again.equals(base)) throw first;
                            json = getNotesJson(again, path);
                        }

                        JSONObject r = new JSONObject(json);
                        out = r;
                        out.put("_id", callbackId == null ? "" : callbackId);
                        noteCachePut(path, out.toString());
                    } catch (Exception e) {
                        try {
                            // 手机服务在但返回空：电脑也不通时，至少把「0 条」如实给页面，而不是报连不上
                            if (phoneEmpty != null) {
                                phoneEmpty.put("_id", callbackId == null ? "" : callbackId);
                                callJs("__nativeNotesJson", phoneEmpty.toString());
                                return;
                            }
                            out.put("_id", callbackId == null ? "" : callbackId);
                            out.put("ok", false);
                            String msg = e.getMessage() == null ? "读取失败" : e.getMessage();
                            if (phoneErr != null && !phoneErr.isEmpty()) msg = msg + " ｜ " + phoneErr;
                            /* 三级兜底：手机原子笔记不通、电脑也不通（拔了数据线）→ 用本地缓存 */
                            String cached = noteCacheGet(pathAndQuery == null ? "" : pathAndQuery.trim());
                            if (cached != null) {
                                JSONObject c = new JSONObject(cached);
                                c.put("_id", callbackId == null ? "" : callbackId);
                                c.put("_offline", true);
                                callJs("__nativeNotesJson", c.toString());
                                return;
                            }
                            out.put("error", msg);
                        } catch (Exception ignored) {}
                    }
                    callJs("__nativeNotesJson", out.toString());
                }
            }, "fuyao-notes-get").start();
        }

        /** 笔记诊断：把每个端口的真实响应码交给页面，不用再靠猜 */
        @JavascriptInterface
        public void notesDiagAsync(final String callbackId) {
            new Thread(new Runnable() {
                @Override
                public void run() {
                    JSONObject out = new JSONObject();
                    try {
                        final java.util.concurrent.ConcurrentHashMap<Integer, String> hits =
                                new java.util.concurrent.ConcurrentHashMap<>();
                        int[] ports = notesPorts();
                        java.util.ArrayList<Thread> ts = new java.util.ArrayList<>();
                        for (final int port : ports) {
                            Thread t = new Thread(new Runnable() {
                                @Override
                                public void run() {
                                    hits.put(port, String.valueOf(phoneProbeCode("http://127.0.0.1:" + port)));
                                }
                            });
                            t.setDaemon(true);
                            ts.add(t);
                            t.start();
                        }
                        long deadline = System.currentTimeMillis() + 4000;
                        for (Thread t : ts) {
                            long left = deadline - System.currentTimeMillis();
                            if (left <= 0) break;
                            try { t.join(left); } catch (InterruptedException ignored) {}
                        }
                        JSONArray arr = new JSONArray();
                        int hitPort = 0;
                        for (int port : ports) {
                            String code = hits.get(port);
                            if (code == null) continue;
                            if ("-1".equals(code)) continue; // 只回有响应的，免得刷一屏
                            JSONObject p = new JSONObject();
                            p.put("port", port);
                            p.put("code", code);
                            arr.put(p);
                            if (hitPort == 0) hitPort = port;
                        }
                        out.put("ok", true);
                        out.put("ports", arr);
                        out.put("hitPort", hitPort);
                        out.put("tokenHint", maskToken(notesToken()));
                        try { out.put("pcBase", store.prefs().getString("pcBase", "")); } catch (Exception ignored) {}
                        if (hitPort > 0) {
                            try {
                                String base = "http://127.0.0.1:" + hitPort;
                                HttpURLConnection c = (HttpURLConnection) new URL(base + "/third-party/notes?limit=1&page=1").openConnection();
                                c.setRequestMethod("GET");
                                c.setConnectTimeout(1500);
                                c.setReadTimeout(3000);
                                c.setRequestProperty("Accept", "application/json");
                                c.setRequestProperty("Authorization", "Bearer " + notesToken());
                                int code = c.getResponseCode();
                                InputStream is = (code >= 200 && code < 300) ? c.getInputStream() : c.getErrorStream();
                                ByteArrayOutputStream bos = new ByteArrayOutputStream();
                                if (is != null) {
                                    byte[] buf = new byte[4096];
                                    int n;
                                    while ((n = is.read(buf)) != -1) bos.write(buf, 0, n);
                                    is.close();
                                }
                                String text = new String(bos.toByteArray(), "UTF-8");
                                c.disconnect();
                                out.put("probeCode", code);
                                out.put("probeBody", text.length() > 320 ? text.substring(0, 320) : text);
                            } catch (Exception e2) {
                                out.put("probeErr", String.valueOf(e2.getMessage()));
                            }
                        }
                    } catch (Exception e) {
                        try { out.put("ok", false); out.put("error", String.valueOf(e.getMessage())); } catch (Exception ignored) {}
                    }
                    try { out.put("_id", callbackId == null ? "" : callbackId); } catch (Exception ignored) {}
                    callJs("__nativeNotesDiag", out.toString());
                }
            }, "fuyao-notes-diag").start();
        }

        @JavascriptInterface
        public String getNotesConfig() {
            JSONObject o = new JSONObject();
            try {
                o.put("token", maskToken(notesToken()));
                int custom = 0;
                try { custom = store.prefs().getInt("notesPort", 0); } catch (Exception ignored) {}
                o.put("port", custom);
            } catch (Exception ignored) {}
            return o.toString();
        }

        @JavascriptInterface
        public String setNotesConfig(String json) {
            try {
                JSONObject o = new JSONObject(json == null ? "{}" : json);
                String t = o.optString("token", "").trim();
                if (t.length() > 8) store.prefs().edit().putString("notesToken", t).apply();
                if (o.has("port")) {
                    int port = o.optInt("port", 0);
                    if (port >= 1 && port <= 65535) store.prefs().edit().putInt("notesPort", port).apply();
                    else store.prefs().edit().remove("notesPort").apply();
                }
                notesPhoneBase = null;   // 配置变了，清缓存重新探
                notesPhoneBaseAt = 0;
                return "{\"ok\":true}";
            } catch (Exception e) {
                return "{\"ok\":false,\"error\":" + JSONObject.quote(String.valueOf(e.getMessage())) + "}";
            }
        }

        /** 用系统浏览器打开链接（下载最新安装包用） */
        @JavascriptInterface
        public void openUrl(String url) {
            try {
                Intent it = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(it);
            } catch (Exception ignored) {
            }
        }

        /** 个股所属概念（东财），给涨停情绪页的概念分组补数据 */
        @JavascriptInterface
        public void conceptsAsync(final String codesCsv) {
            new Thread(new Runnable() {
                @Override
                public void run() {
                    callJs("__nativeConcepts", concepts(codesCsv));
                }
            }).start();
        }

        @JavascriptInterface
        public String concepts(String codesCsv) {
            try {
                JSONObject map = Concepts.batch(codesCsv);
                JSONObject o = new JSONObject();
                o.put("ok", true);
                o.put("map", map);
                o.put("count", map.length());
                return o.toString();
            } catch (Exception e) {
                return "{\"ok\":false,\"error\":\"概念查询失败\"}";
            }
        }

        /** 连板池：抓一次东财涨停/炸板/跌停 + 同花顺涨停原因，给热榜补「连板数 / 概念」 */
        @JavascriptInterface
        public String limitRefresh() {
            try {
                JSONObject snap = LimitLite.refresh(store);
                JSONObject o = new JSONObject();
                o.put("ok", true);
                o.put("snapshot", snap);
                o.put("latest", snap);
                return o.toString();
            } catch (Exception e) {
                try {
                    JSONObject o = new JSONObject();
                    o.put("ok", false);
                    o.put("error", e.getMessage() == null ? "连板数据抓取失败" : e.getMessage());
                    return o.toString();
                } catch (Exception ignored) {
                    return "{\"ok\":false}";
                }
            }
        }

        /** 异步版：网络抓取放后台线程，避免卡住页面（回调 window.__nativeLimit） */
        @JavascriptInterface
        public void limitRefreshAsync() {
            new Thread(new Runnable() {
                @Override
                public void run() {
                    String json = limitRefresh();
                    callJs("__nativeLimit", json);
                }
            }).start();
        }

        /** 按 24h 记录档位取对应交易日的涨停池（盘前自动回退上一交易日），回调 window.__nativeLimitDay */
        @JavascriptInterface
        public void limitDayAsync(final String recordId) {
            new Thread(new Runnable() {
                @Override
                public void run() {
                    String out;
                    try {
                        JSONObject snap = LimitLite.dayForRecord(store, recordId);
                        JSONObject o = new JSONObject();
                        o.put("ok", true);
                        o.put("recordId", recordId);
                        o.put("snapshot", snap);
                        o.put("latest", snap);
                        out = o.toString();
                    } catch (Exception e) {
                        try {
                            JSONObject o = new JSONObject();
                            o.put("ok", false);
                            o.put("recordId", recordId);
                            o.put("error", e.getMessage() == null ? "连板数据抓取失败" : e.getMessage());
                            out = o.toString();
                        } catch (Exception ignored) {
                            out = "{\"ok\":false}";
                        }
                    }
                    callJs("__nativeLimitDay", out);
                }
            }).start();
        }

        @JavascriptInterface
        public String limitCached() {
            try {
                JSONObject snap = LimitLite.cached(store);
                JSONObject o = new JSONObject();
                if (snap == null) {
                    o.put("ok", false);
                } else {
                    o.put("ok", true);
                    o.put("snapshot", snap);
                    o.put("latest", snap);
                }
                return o.toString();
            } catch (Exception e) {
                return "{\"ok\":false}";
            }
        }

        /** 取个股日 K（点击榜单行时用） */        @JavascriptInterface
        public String kline(String code, int days) {
            try {
                // days<=0 = 取全部；正数则限制在 [10, 500] 天，避免接口压力过大
                int d = days <= 0 ? 0 : Math.min(Math.max(days, 10), 500);
                return Capture.kline(store.key(), code, d);
            } catch (Exception e) {
                JSONObject o = new JSONObject();
                try {
                    o.put("ok", false);
                    o.put("error", e.getMessage() == null ? "取 K 线失败" : e.getMessage());
                } catch (Exception ignored) {
                }
                return o.toString();
            }
        }

        /** 批量删除本地记录，返回 {ok,deleted,missing,tomb} */
        @JavascriptInterface
        public String deleteRecords(String idsJson) {
            int deleted = 0;
            int missing = 0;
            java.util.List<String> okIds = new java.util.ArrayList<>();
            try {
                JSONArray arr = new JSONArray(idsJson == null ? "[]" : idsJson);
                for (int i = 0; i < arr.length(); i++) {
                    String id = arr.optString(i, "");
                    if (!store.safeId(id)) continue;
                    File f = new File(store.dir, id + ".json");
                    if (f.exists()) {
                        if (f.delete()) { deleted++; okIds.add(id); }
                    } else {
                        missing++;
                        okIds.add(id); // 文件本就不存在，也记墓碑，确保不会被补抓写回
                    }
                }
            } catch (Exception ignored) {
            }
            int tomb = 0;
            try { tomb = store.delMark(okIds); } catch (Exception ignored) {}
            return "{\"ok\":true,\"deleted\":" + deleted + ",\"missing\":" + missing + ",\"tomb\":" + tomb + "}";
        }

        /** 读取墓碑：{ok,count,ids} */
        @JavascriptInterface
        public String listDeleted() {
            java.util.Set<String> s;
            try { s = store.delSet(); } catch (Exception e) { s = new java.util.LinkedHashSet<>(); }
            return "{\"ok\":true,\"count\":" + s.size() + ",\"ids\":" + new JSONArray(s).toString() + "}";
        }

        /** 清墓碑（整库或指定 id）：{ok,count} */
        @JavascriptInterface
        public String clearDeleted(String idsJson) {
            java.util.List<String> ids = new java.util.ArrayList<>();
            try {
                JSONArray arr = new JSONArray(idsJson == null ? "[]" : idsJson);
                for (int i = 0; i < arr.length(); i++) ids.add(arr.optString(i, ""));
            } catch (Exception ignored) {
            }
            int left = 0;
            try { left = store.delClear(ids); } catch (Exception ignored) {}
            return "{\"ok\":true,\"count\":" + left + "}";
        }
    }

    private void callJs(final String fn, final String arg) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (web == null) return;
                String js = "window." + fn + " && window." + fn + "(" + JSONObject.quote(arg) + ");";
                web.evaluateJavascript(js, null);
            }
        });
    }

    /** 手机 → 电脑 8790 的 JSON GET；用于笔记列表和正文 */
    private String getNotesJson(String base, String pathAndQuery) throws Exception {
        String urlStr = base.replaceAll("/+$", "") + pathAndQuery;
        HttpURLConnection c = (HttpURLConnection) new URL(urlStr).openConnection();
        try {
            c.setRequestMethod("GET");
            c.setConnectTimeout(8000);
            c.setReadTimeout(15000);
            c.setRequestProperty("Accept", "application/json");

            int code = c.getResponseCode();
            InputStream is = (code >= 200 && code < 300) ? c.getInputStream() : c.getErrorStream();
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            if (is != null) {
                byte[] buf = new byte[4096];
                int n;
                while ((n = is.read(buf)) != -1) bos.write(buf, 0, n);
                is.close();
            }
            String text = new String(bos.toByteArray(), "UTF-8");
            if (code < 200 || code >= 300) {
                throw new Exception("HTTP " + code + (text.isEmpty() ? "" : " " + text));
            }
            return text;
        } finally {
            c.disconnect();
        }
    }

    /* ---------- 手机本地笔记 HTTP 直连 ---------- */
    /** 令牌：优先用设置里填过的，没有就用内置的 */
    private String notesToken() {
        try {
            String t = store.prefs().getString("notesToken", "");
            if (t != null && t.trim().length() > 8) return t.trim();
        } catch (Exception ignored) {}
        return NOTES_PHONE_TOKEN;
    }

    private String maskToken(String t) {
        if (t == null || t.length() == 0) return "（空）";
        if (t.length() <= 8) return "****";
        return t.substring(0, 4) + "…" + t.substring(t.length() - 4) + "（" + t.length() + " 位）";
    }

    /** 端口顺序：设置里指定的排最前，其余按默认表 */
    private int[] notesPorts() {
        int custom = 0;
        try { custom = store.prefs().getInt("notesPort", 0); } catch (Exception ignored) {}
        if (custom < 1 || custom > 65535) return NOTES_PHONE_PORTS;
        int[] all = new int[NOTES_PHONE_PORTS.length + 1];
        all[0] = custom;
        System.arraycopy(NOTES_PHONE_PORTS, 0, all, 1, NOTES_PHONE_PORTS.length);
        return all;
    }

    private synchronized String phoneNotesBase() {
        long now = System.currentTimeMillis();
        if (notesPhoneBase != null && now - notesPhoneBaseAt < 20000) return notesPhoneBase;
        // 端口很多，逐个串行探测会超过页面 15 秒超时，这里并发探，2.5 秒内出结果
        final java.util.concurrent.atomic.AtomicReference<String> found =
                new java.util.concurrent.atomic.AtomicReference<>();
        java.util.ArrayList<Thread> ts = new java.util.ArrayList<>();
        for (final int port : notesPorts()) {
            Thread t = new Thread(new Runnable() {
                @Override
                public void run() {
                    if (found.get() != null) return;
                    String base = "http://127.0.0.1:" + port;
                    if (phoneProbe(base)) found.compareAndSet(null, base);
                }
            });
            t.setDaemon(true);
            ts.add(t);
            t.start();
        }
        long deadline = System.currentTimeMillis() + 2500;
        for (Thread t : ts) {
            long left = deadline - System.currentTimeMillis();
            if (left <= 0) break;
            try { t.join(left); } catch (InterruptedException ignored) {}
        }
        String hit = found.get();
        if (hit != null) {
            notesPhoneBase = hit;
            notesPhoneBaseAt = now;
            return hit;
        }
        notesPhoneBase = null;
        notesPhoneBaseAt = 0;
        return null;
    }

    /** 探测一次，返回 HTTP 状态码；-1 表示根本没连上（端口没开 / 不是 HTTP 服务） */
    private int phoneProbeCode(String base) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(base + "/third-party/notes?limit=1&page=1").openConnection();
            c.setRequestMethod("GET");
            c.setConnectTimeout(700);
            c.setReadTimeout(1200);
            c.setRequestProperty("Accept", "application/json");
            c.setRequestProperty("Authorization", "Bearer " + notesToken());
            return c.getResponseCode();
        } catch (Exception e) {
            return -1;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    /**
     * 端口上有没有原子笔记服务：只看「能不能收到 HTTP 响应」。
     * 401/403 也说明服务在（令牌问题另说），早先要求 2xx 会把「令牌过期」误判成「服务不存在」，
     * 于是一路回落到电脑端，表现就是笔记页什么都出不来。
     */
    private boolean phoneProbe(String base) {
        return phoneProbeCode(base) > 0;
    }

    private String phoneHttp(String base, String method, String rel, String body) throws Exception {
        String urlStr = base + rel;
        HttpURLConnection c = (HttpURLConnection) new URL(urlStr).openConnection();
        try {
            c.setRequestMethod(method);
            c.setConnectTimeout(4000);
            c.setReadTimeout(12000);
            c.setRequestProperty("Accept", "application/json");
            c.setRequestProperty("Authorization", "Bearer " + notesToken());
            if (body != null) {
                c.setDoOutput(true);
                c.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                byte[] data = body.getBytes("UTF-8");
                c.setFixedLengthStreamingMode(data.length);
                OutputStream os = c.getOutputStream();
                os.write(data);
                os.close();
            }
            int code = c.getResponseCode();
            InputStream is = (code >= 200 && code < 300) ? c.getInputStream() : c.getErrorStream();
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            if (is != null) {
                byte[] buf = new byte[4096];
                int n;
                while ((n = is.read(buf)) != -1) bos.write(buf, 0, n);
                is.close();
            }
            String text = new String(bos.toByteArray(), "UTF-8");
            if (code < 200 || code >= 300) throw new Exception("HTTP " + code);
            return text;
        } finally {
            c.disconnect();
        }
    }

    private String stripPlain(String html) {
        if (html == null) return "";
        String plain = html.replaceAll("<[^>]*>", " ").replaceAll("\\s+", " ").trim();
        return plain.length() > 120 ? plain.substring(0, 120) : plain;
    }

    private JSONObject phoneTranslateList(String raw) throws Exception {
        JSONObject v = new JSONObject(raw);
        // 兼容几种返回结构：{data:[...]} / {data:{items|list|notes:[...]}} / {items|list:[...]}
        JSONArray arr = v.optJSONArray("data");
        if (arr == null) {
            JSONObject d = v.optJSONObject("data");
            if (d != null) {
                arr = d.optJSONArray("items");
                if (arr == null) arr = d.optJSONArray("list");
                if (arr == null) arr = d.optJSONArray("notes");
            }
        }
        if (arr == null) arr = v.optJSONArray("items");
        if (arr == null) arr = v.optJSONArray("list");
        if (arr == null) arr = v.optJSONArray("notes");
        if (arr == null) arr = new JSONArray();
        JSONArray notes = new JSONArray();
        for (int i = 0; i < arr.length(); i++) {
            JSONObject d = arr.optJSONObject(i);
            if (d == null) continue;
            JSONObject n = new JSONObject();
            n.put("id", d.optString("id", d.optString("guid", "")));
            n.put("title", d.optString("title", d.optString("name", "")));
            n.put("folder", d.optString("folder", "全部"));
            n.put("created", d.optString("created", d.optString("createTime", "")));
            n.put("updated", d.optString("updated", d.optString("modifyTime", d.optString("updateTime", ""))));
            n.put("preview", stripPlain(d.optString("content", d.optString("html", d.optString("summary", "")))));
            notes.put(n);
        }
        int total = notes.length();
        JSONObject vm = v.optJSONObject("meta");
        if (vm != null) total = vm.optInt("total", total);
        JSONObject meta = new JSONObject();
        meta.put("total", total);
        meta.put("page", 1);
        meta.put("pageSize", notes.length());
        JSONObject out = new JSONObject();
        out.put("ok", true);
        out.put("mode", "phone");
        out.put("notes", notes);
        out.put("meta", meta);
        return out;
    }

    private JSONObject phoneTranslateRead(String raw) throws Exception {
        JSONObject v = new JSONObject(raw);
        JSONObject d = v.optJSONObject("data");
        if (d == null) d = v.optJSONObject("note");
        if (d == null) d = v;
        JSONObject note = new JSONObject();
        note.put("id", d.optString("id", d.optString("guid", "")));
        note.put("title", d.optString("title", d.optString("name", "")));
        note.put("folder", d.optString("folder", "全部"));
        note.put("created", d.optString("created", d.optString("createTime", "")));
        note.put("updated", d.optString("updated", d.optString("modifyTime", d.optString("updateTime", ""))));
        String body = d.optString("content", "");
        if (body.isEmpty()) body = d.optString("html", "");
        if (body.isEmpty()) body = d.optString("body", "");
        note.put("content", body);
        JSONObject out = new JSONObject();
        out.put("ok", true);
        out.put("mode", "phone");
        out.put("note", note);
        return out;
    }

    /** 手机 → 电脑 8790 的 JSON POST；Token 只在电脑端读取，不经过手机 */
    private String postNotesJson(String base, String body) throws Exception {
        String urlStr = base.replaceAll("/+$", "") + "/api/notes/save";
        HttpURLConnection c = (HttpURLConnection) new URL(urlStr).openConnection();
        try {
            c.setRequestMethod("POST");
            c.setConnectTimeout(8000);
            c.setReadTimeout(15000);
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/json; charset=utf-8");
            byte[] data = body.getBytes("UTF-8");
            c.setFixedLengthStreamingMode(data.length);
            OutputStream os = c.getOutputStream();
            os.write(data);
            os.close();

            int code = c.getResponseCode();
            InputStream is = (code >= 200 && code < 300) ? c.getInputStream() : c.getErrorStream();
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            if (is != null) {
                byte[] buf = new byte[4096];
                int n;
                while ((n = is.read(buf)) != -1) bos.write(buf, 0, n);
                is.close();
            }
            String text = new String(bos.toByteArray(), "UTF-8");
            if (code < 200 || code >= 300) {
                throw new Exception("HTTP " + code + (text.isEmpty() ? "" : " " + text));
            }
            return text;
        } finally {
            c.disconnect();
        }
    }

    private String nextHour() {
        try {
            Calendar c = Calendar.getInstance();
            c.add(Calendar.HOUR_OF_DAY, 1);
            c.set(Calendar.MINUTE, 0);
            c.set(Calendar.SECOND, 0);
            return new SimpleDateFormat("yyyy-MM-dd HH:00", Locale.US).format(c.getTime());
        } catch (Exception e) {
            return "";
        }
    }

    private String saveToDownloads(String name, String content) {
        try {
            byte[] data = ("\ufeff" + content).getBytes("UTF-8");
            if (Build.VERSION.SDK_INT >= 29) {
                ContentValues cv = new ContentValues();
                cv.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
                cv.put(MediaStore.MediaColumns.MIME_TYPE, name.endsWith(".csv") ? "text/csv" : "text/plain");
                cv.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
                Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                if (uri == null) return "";
                OutputStream os = getContentResolver().openOutputStream(uri);
                if (os == null) return "";
                os.write(data);
                os.close();
                return "下载/" + name;
            }
            File dir = getExternalFilesDir(null);
            if (dir == null) return "";
            File f = new File(dir, name);
            FileOutputStream fos = new FileOutputStream(f);
            fos.write(data);
            fos.close();
            return f.getAbsolutePath();
        } catch (Exception e) {
            return "";
        }
    }
}
