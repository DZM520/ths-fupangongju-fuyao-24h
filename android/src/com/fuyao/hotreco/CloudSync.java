package com.fuyao.hotreco;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TimeZone;

/**
 * 云端公开数据源同步：GitHub Pages / jsDelivr 双源互为备份。
 * 走 HTTPS 公网，不依赖电脑开机、同一 Wi-Fi 或固定 IP。
 * 云端是 {fields:[...], rows:[[...]]}，需转换成本地对象数组格式。
 * 只新增本机没有的 id，不覆盖已有记录。
 */
class CloudSync {

    private static final String[] SOURCES = {
            // 顺序依据实测：fastly 的 @main 缓存最新；主域 jsDelivr 会落后约 1 天
            "https://fastly.jsdelivr.net/gh/huuohuo/fuyao-hot@main/docs",
            "https://cdn.jsdelivr.net/gh/huuohuo/fuyao-hot@main/docs",
            "https://gcore.jsdelivr.net/gh/huuohuo/fuyao-hot@main/docs",
            "https://raw.githubusercontent.com/huuohuo/fuyao-hot/main/docs",
            "https://huuohuo.github.io/fuyao-hot"
    };
    private static final int MAX_NEW = 120;
    /* 一次性补全：东财 em 列是 2026-12-04 15:00 才上线的，只有最近若干条记录有值。
       老版本同步下来的记录缺 emRank 字段，升级后对最近这些记录重下一次即可补全。
       新 convert 会写入 emRank 字段（哪怕是 null），故不会重复下载。 */
    private static final int EM_BACKFILL_LEN = 72;

    private static final String[] FIELDS = {"rank", "code", "name", "price", "chg", "heat", "ex", "em"};
    private static JSONObject state = newState();

    private static JSONObject newState() {
        JSONObject o = new JSONObject();
        try {
            o.put("running", false).put("done", false)
                    .put("added", 0).put("skipped", 0).put("failed", 0)
                    .put("cloudTotal", 0).put("alreadyHave", 0)
                    .put("source", "").put("error", "").put("errors", "");
        } catch (Exception ignored) {
        }
        return o;
    }

    private static synchronized void set(String k, Object v) {
        try {
            state.put(k, v);
        } catch (Exception ignored) {
        }
    }

    private static synchronized void inc(String k) {
        try {
            state.put(k, state.optInt(k, 0) + 1);
        } catch (Exception ignored) {
        }
    }

    static synchronized String status() {
        return state.toString();
    }

    /** 由 WebView 的 JS 调用；立即返回，实际同步在后台线程，JS 轮询 status() */
    static synchronized void start(final Store store) {
        if (state.optBoolean("running", false)) return;
        state = newState();
        set("running", true);
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    runSync(store);
                } catch (Exception e) {
                    set("error", e.getMessage() == null ? "未知错误" : e.getMessage());
                } finally {
                    set("running", false);
                    set("done", true);
                }
            }
        }, "fuyao-cloud-sync").start();
    }

    private static void runSync(Store store) throws Exception {
        // 多源取条目最多的 times.json：CDN 各节点缓存不同步，只取第一个源会因缓存滞后漏数据
        JSONObject idx = null;
        String base = null;
        int maxTimes = -1;
        StringBuilder errs = new StringBuilder();
        for (String s : SOURCES) {
            try {
                JSONObject d = getJson(s + "/times.json");
                JSONArray ts = d.optJSONArray("times");
                if (ts == null) continue;
                if (ts.length() > maxTimes) { maxTimes = ts.length(); idx = d; base = s; }
            } catch (Exception e) {
                errs.append(host(s)).append(": ").append(e.getMessage()).append("；");
            }
        }
        if (idx == null) {
            set("error", "云端源都取不到：" + errs);
            return;
        }
        set("source", base);
        JSONArray times = idx.optJSONArray("times");
        set("cloudTotal", times.length());

        // “已有”必须内容有效：本地文件存在但空/损坏应视为没有并重新下载
        Set<String> local = new HashSet<>();
        for (String id : store.ids()) {
            if (validLocal(store, id)) local.add(id);
        }
        int already = 0;
        for (int i = 0; i < times.length(); i++) {
            JSONObject t = times.optJSONObject(i);
            String id = t == null ? "" : t.optString("id", "");
            if (!id.isEmpty() && local.contains(id)) already++;
        }
        set("alreadyHave", already);

        // 本机哪些小时已经有记录：这些小时整段不再从云端补（云端抖动 10:03 不会跟本地整点 10:00 并存）
        Map<String, Integer> localHours = new HashMap<>();
        for (String id : local) {
            String[] hm = hourMinute(id);
            if (hm == null) continue;
            int m = Integer.parseInt(hm[1]);
            Integer cur = localHours.get(hm[0]);
            if (cur == null || m < cur) localHours.put(hm[0], m);
        }

        // 云端同一小时可能有多条（整点前后抖动）：只留离整点最近的那条
        Map<String, JSONObject> byHour = new LinkedHashMap<>();
        List<JSONObject> noHour = new ArrayList<>();
        int dedup = 0;
        for (int i = 0; i < times.length(); i++) {
            JSONObject t = times.optJSONObject(i);
            String id = t == null ? "" : t.optString("id", "");
            if (id.isEmpty() || !id.matches("^[0-9A-Za-z_\\-]{4,40}$")) continue;
            String[] hm = hourMinute(t.optString("time", id));
            if (hm == null) { noHour.add(t); continue; }
            JSONObject cur = byHour.get(hm[0]);
            if (cur == null) { byHour.put(hm[0], t); continue; }
            String[] cm = hourMinute(cur.optString("time", cur.optString("id", "")));
            if (cm != null && Integer.parseInt(hm[1]) < Integer.parseInt(cm[1])) byHour.put(hm[0], t);
            dedup++;
        }
        List<JSONObject> picked = new ArrayList<>(byHour.values());
        picked.addAll(noHour);
        set("cloudDedup", dedup);

        int todo = 0, skippedByHour = 0;
        for (int i = 0; i < picked.size() && todo < MAX_NEW; i++) {
            JSONObject t = picked.get(i);
            String id = t == null ? "" : t.optString("id", "");
            if (id.isEmpty() || !id.matches("^[0-9A-Za-z_\\-]{4,40}$")) continue;
            // 东财 em 列补全：最近 EM_BACKFILL_LEN 条若本地缺 emRank 字段，强制重下
            boolean needEm = local.contains(id) && i < EM_BACKFILL_LEN && !hasEmRank(store, id);
            if (local.contains(id) && !needEm) continue;
            String[] hm = hourMinute(t.optString("time", id));
            if (!needEm && hm != null && localHours.containsKey(hm[0])) { skippedByHour++; continue; }
            todo++;

            JSONObject doc = null;
            for (String s : SOURCES) {
                try {
                    JSONObject d = getJson(s + "/records/" + id + ".json");
                    if (d.optJSONArray("rows") != null) {
                        doc = d;
                        break;
                    }
                } catch (Exception ignored) {
                }
            }
            if (doc == null) {
                inc("failed");
                set("errors", appendErr(state.optString("errors", ""), id + ": 所有源均下载失败（网络抖动/CDN未同步）"));
                continue;
            }
            String json = convert(doc);
            if (json == null) {
                inc("failed");
                set("errors", appendErr(state.optString("errors", ""), id + ": 格式转换失败"));
                continue;
            }
            if (store.write(id, json)) inc("added");
            else {
                inc("failed");
                set("errors", appendErr(state.optString("errors", ""), id + ": 本地写入失败"));
            }
        }
        set("skippedByHour", skippedByHour);
    }

    /** 时间/记录 id → {小时键 "yyyy-MM-dd HH", 分钟}；不认识的格式返回 null */
    private static String[] hourMinute(String s) {
        if (s == null) return null;
        String str = s.replace('_', ' ');
        if (str.length() < 16) return null;
        String date = str.substring(0, 10);
        char c10 = str.charAt(10);
        if (c10 != ' ' && c10 != 'T') return null;
        String hh = str.substring(11, 13);
        char sep = str.charAt(13);
        if (sep != ':' && sep != '-') return null;
        String mm = str.substring(14, 16);
        if (!date.matches("^\\d{4}-\\d{2}-\\d{2}$") || !hh.matches("^\\d{2}$") || !mm.matches("^\\d{2}$")) return null;
        return new String[]{date + " " + hh, mm};
    }

    /** 本地记录是否缺 emRank 字段（东财 em 列补全用；缺则重下） */
    private static boolean hasEmRank(Store store, String id) {
        String json = store.read(id);
        if (json == null) return false;
        return json.contains("\"emRank\"");
    }

    /** 本地记录内容是否有效：文件存在但 rows 为空/损坏视为无效，需重新下载 */
    private static boolean validLocal(Store store, String id) {
        String json = store.read(id);
        if (json == null) return false;
        try {
            JSONObject o = new JSONObject(json);
            JSONArray rows = o.optJSONArray("rows");
            return rows != null && rows.length() > 0;
        } catch (Exception e) {
            return false;
        }
    }

    /** 云端一条记录 → 本地记录 JSON；字段与 renderTable / 走势页依赖一致 */
    private static String convert(JSONObject doc) throws Exception {
        String id = doc.optString("id", "");
        JSONArray rows = doc.optJSONArray("rows");
        if (id.isEmpty() || rows == null || rows.length() == 0) return null;

        int[] ix = new int[FIELDS.length];
        JSONArray f = doc.optJSONArray("fields");
        for (int k = 0; k < FIELDS.length; k++) ix[k] = f == null ? k : indexOf(f, FIELDS[k]);

        JSONArray out = new JSONArray();
        for (int i = 0; i < rows.length(); i++) {
            JSONArray r = rows.optJSONArray(i);
            if (r == null) continue;
            String code = strAt(r, ix[1], "");
            String ex = strAt(r, ix[6], "");
            String suffix = "沪".equals(ex) ? ".SH" : ("京".equals(ex) || "北".equals(ex) ? ".BJ" : ".SZ");
            JSONObject o = new JSONObject();
            o.put("rank", at(r, ix[0], i + 1));
            o.put("ticker", code);
            o.put("thscode", code.isEmpty() ? "" : code + suffix);
            o.put("name", strAt(r, ix[2], ""));
            o.put("price", numAt(r, ix[3]));
            o.put("changePct", numAt(r, ix[4]));
            o.put("heat", numAt(r, ix[5]));
            o.put("exchange", ex);
            // 东财人气榜名次（云端 feed 的 em 列，功能上线后部分记录有值）
            Object em = ix.length > 7 ? numAt(r, ix[7]) : JSONObject.NULL;
            o.put("emRank", em);
            out.put(o);
        }
        if (out.length() == 0) return null;

        String time = doc.optString("time", "");
        if (time.isEmpty()) time = id.replace('_', ' ');
        JSONObject rec = new JSONObject();
        rec.put("id", id);
        rec.put("sheetName", id);
        rec.put("capturedAt", time);
        rec.put("capturedAtIso", cloudIso(time));
        rec.put("reason", "cloud");
        rec.put("count", out.length());
        rec.put("rows", out);
        return rec.toString();
    }

    private static String appendErr(String cur, String add) {
        String s = cur.isEmpty() ? add : cur + "；" + add;
        return s.length() > 400 ? s.substring(0, 400) : s;
    }

    private static int indexOf(JSONArray a, String s) {
        for (int i = 0; i < a.length(); i++) if (s.equals(a.optString(i, ""))) return i;
        return -1;
    }

    private static Object at(JSONArray r, int i, Object def) {
        if (i < 0 || i >= r.length() || r.isNull(i)) return def;
        Object v = r.opt(i);
        return v == null ? def : v;
    }

    private static String strAt(JSONArray r, int i, String def) {
        return String.valueOf(at(r, i, def));
    }

    private static Object numAt(JSONArray r, int i) {
        Object v = at(r, i, null);
        if (v instanceof Number) return v;
        if (v == null) return JSONObject.NULL;
        try {
            return Double.parseDouble(String.valueOf(v));
        } catch (Exception e) {
            return JSONObject.NULL;
        }
    }

    /** "2026-11-09 12:00" 按北京时间转 ISO */
    private static String cloudIso(String time) {
        try {
            SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.CHINA);
            f.setTimeZone(TimeZone.getTimeZone("Asia/Shanghai"));
            java.util.Date d = f.parse(time);
            SimpleDateFormat o = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.CHINA);
            o.setTimeZone(TimeZone.getTimeZone("Asia/Shanghai"));
            return o.format(d) + "+08:00";
        } catch (Exception e) {
            return "";
        }
    }

    /** 带重试的 JSON 下载：单源内试 3 次（网络抖动/限流常有短暂性） */
    private static JSONObject getJson(String path) throws Exception {
        Exception last = null;
        for (int i = 0; i < 3; i++) {
            try {
                String text = get(path + "?_t=" + System.currentTimeMillis());
                return new JSONObject(text);
            } catch (Exception e) {
                last = e;
                if (i < 2) {
                    try { Thread.sleep(300 * (i + 1)); } catch (InterruptedException ignored) {}
                }
            }
        }
        throw last;
    }

    private static String get(String url) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(8000);
        c.setReadTimeout(12000);
        c.setInstanceFollowRedirects(true);
        c.setRequestProperty("Accept", "application/json");
        int code = c.getResponseCode();
        InputStream is = code >= 400 ? c.getErrorStream() : c.getInputStream();
        String text = readAll(is);
        c.disconnect();
        if (code >= 400) throw new Exception("HTTP " + code);
        return text;
    }

    private static String readAll(InputStream is) throws Exception {
        if (is == null) return "";
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = is.read(buf)) > 0) bos.write(buf, 0, n);
        is.close();
        return bos.toString("UTF-8");
    }

    private static String host(String s) {
        try {
            return new URL(s).getHost();
        } catch (Exception e) {
            return s;
        }
    }
}
