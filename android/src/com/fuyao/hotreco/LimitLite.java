package com.fuyao.hotreco;

import org.json.JSONArray;
import org.json.JSONObject;

import android.util.Log;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Date;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 连板池（东财公开接口）精简版：给手机补「连板数 / 涨停原因 / 炸板 / 跌停」。
 * 与电脑端 lib/limit-pool.js 同源，只做展示需要的字段，情绪分按同一套规则粗算。
 */
class LimitLite {

    private static final String EM_UT = "7eea3edcaed734bea9cbfc24409ed989";
    private static final String UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36";

    private static class Pool {
        String qdate = "";
        List<JSONObject> list = new ArrayList<>();
    }

    private static String ymd(Date d) {
        return new SimpleDateFormat("yyyyMMdd", Locale.US).format(d);
    }

    private static String pad(int n) { return n < 10 ? "0" + n : "" + n; }

    private static String fmtTime(int v) {
        if (v <= 0) return "";
        String s = String.format(Locale.US, "%06d", v);
        return s.substring(0, 2) + ":" + s.substring(2, 4);
    }

    private static String get(String url, Map<String, String> headers, int timeoutMs) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(8000);
        c.setReadTimeout(timeoutMs);
        c.setRequestProperty("User-Agent", UA);
        c.setRequestProperty("Accept", "*/*");
        if (headers != null) for (Map.Entry<String, String> e : headers.entrySet()) c.setRequestProperty(e.getKey(), e.getValue());
        int code = c.getResponseCode();
        InputStream is = code >= 400 ? c.getErrorStream() : c.getInputStream();
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        if (is != null) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = is.read(buf)) > 0) bos.write(buf, 0, n);
            is.close();
        }
        c.disconnect();
        if (code >= 400) throw new Exception("HTTP " + code);
        return bos.toString("UTF-8");
    }

    private static Pool fetchPool(String endpoint, String dateYmd, String sort) throws Exception {
        Pool out = new Pool();
        for (int page = 0; page < 12; page++) {
            String url = "https://push2ex.eastmoney.com/" + endpoint +
                    "?ut=" + EM_UT + "&dpt=wz.ztzt&Pageindex=" + page + "&pagesize=100&date=" + dateYmd +
                    "&sort=" + URLEncoder.encode(sort, "UTF-8");
            JSONObject root = new JSONObject(get(url, null, 12000));
            JSONObject data = root.optJSONObject("data");
            if (data == null) break;
            if (data.has("qdate")) out.qdate = data.optString("qdate", "");
            JSONArray pool = data.optJSONArray("pool");
            if (pool == null || pool.length() == 0) break;
            for (int i = 0; i < pool.length(); i++) {
                JSONObject it = pool.optJSONObject(i);
                if (it != null) out.list.add(it);
            }
            int total = data.optInt("tc", 0);
            if (out.list.size() >= total || pool.length() < 100) break;
        }
        return out;
    }

    /** 同花顺涨停原因：code -> [reason, boardType, sucRate] */
    private static Map<String, String[]> fetchReasons(String dateYmd) {
        Map<String, String[]> map = new HashMap<>();
        try {
            String url = "https://data.10jqka.com.cn/dataapi/limit_up/limit_up_pool?page=1&limit=200" +
                    "&field=199112,10,9001,330323,330324,330325,9002,330329,133971,133970,1968584,3475914,9003,9004" +
                    "&filter=HS,GEM2STAR&order_field=330324&order_type=0&date=" + dateYmd;
            Map<String, String> h = new HashMap<>();
            h.put("Referer", "https://data.10jqka.com.cn/datacenterph/limitup/limtupInfo.html");
            h.put("Accept", "*/*");
            JSONObject root = new JSONObject(get(url, h, 9000));
            if (root.optInt("status_code", -1) != 0) {
                Log.w("FuyaoLimit", "THS status_code=" + root.optInt("status_code", -1) + " date=" + dateYmd);
                return map;
            }
            JSONObject data = root.optJSONObject("data");
            JSONArray info = data == null ? null : data.optJSONArray("info");
            if (info == null) return map;
            for (int i = 0; i < info.length(); i++) {
                JSONObject it = info.optJSONObject(i);
                if (it == null) continue;
                String code = it.optString("code", "");
                if (code.isEmpty()) continue;
                double sr = it.optDouble("limit_up_suc_rate", Double.NaN);
                String suc = Double.isNaN(sr) ? "" : String.format(Locale.US, "%.1f", sr * 100);
                map.put(code, new String[]{
                        it.optString("reason_type", "").trim(),
                        it.optString("limit_up_type", "").trim(),
                        suc,
                });
            }
        } catch (Exception e) {
            Log.w("FuyaoLimit", "THS failed: " + e);
        }
        return map;
    }

    /* 同一天多个 24h 档位共用一份当日涨停池；最多留 6 个交易日，避免反复打接口 */
    private static final LinkedHashMap<String, JSONObject> DAY_MEM =
            new LinkedHashMap<String, JSONObject>(8, 0.75f, true) {
                @Override
                protected boolean removeEldestEntry(Map.Entry<String, JSONObject> eldest) {
                    return size() > 6;
                }
            };

    private static String shiftYmd(String ymd, int days) {
        try {
            SimpleDateFormat f = new SimpleDateFormat("yyyyMMdd", Locale.US);
            f.setLenient(false);
            Date d = f.parse(ymd);
            Calendar c = Calendar.getInstance();
            c.setTime(d);
            c.add(Calendar.DAY_OF_MONTH, days);
            return ymd(c.getTime());
        } catch (Exception e) {
            return ymd(new Date());
        }
    }

    /** 缓存是否还能直接用于某一天：历史日永久复用；当天盘中 2 分钟；收盘后 15:00 起的快照当天不再重抓 */
    private static boolean isFresh(String ymd, JSONObject snap) {
        if (snap == null || snap.optInt("v", 0) != 2) return false;
        if (!ymd.equals(snap.optString("tradeDate", ""))) return false;
        if (!ymd.equals(ymd(new Date()))) return true;
        try {
            Date cap = new SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.US)
                    .parse(snap.optString("capturedAt", snap.optString("at", "")));
            if (cap == null) return false;
            Calendar now = Calendar.getInstance();
            Calendar capCal = Calendar.getInstance();
            capCal.setTime(cap);
            int nowMin = now.get(Calendar.HOUR_OF_DAY) * 60 + now.get(Calendar.MINUTE);
            int capMin = capCal.get(Calendar.HOUR_OF_DAY) * 60 + capCal.get(Calendar.MINUTE);
            if (nowMin >= 15 * 60 + 5) return capMin >= 15 * 60;
            return System.currentTimeMillis() - cap.getTime() < 120000L;
        } catch (Exception e) {
            return false;
        }
    }

    private static JSONObject reusable(Store store, String dateYmd) {
        JSONObject hit = DAY_MEM.get(dateYmd);
        if (hit != null && isFresh(dateYmd, hit)) return hit;
        JSONObject old = cached(store);
        if (old != null && dateYmd.equals(old.optString("tradeDate", "")) && isFresh(dateYmd, old)) {
            DAY_MEM.put(dateYmd, old);
            return old;
        }
        return null;
    }

    /**
     * 按日期取涨停池：先看内存/最新缓存，再抓东财历史池。
     * 盘前或周末用上一交易日时 allowPrev=true，最多回退 12 个自然日（覆盖长假）。
     */
    private static synchronized JSONObject snapshotForDate(Store store, String startYmd, boolean allowPrev) throws Exception {
        String cursor = startYmd;
        JSONObject stale = null;
        String today = ymd(new Date());
        Calendar nowCal = Calendar.getInstance();
        int nowMin = nowCal.get(Calendar.HOUR_OF_DAY) * 60 + nowCal.get(Calendar.MINUTE);
        for (int step = 0; step < 12; step++) {
            /* 今天 09:30 前东财没有当日池（接口会回吐上一交易日），直接回退，不能把昨天标成今天 */
            if (cursor.equals(today) && nowMin < 9 * 60 + 30) {
                if (!allowPrev) throw new Exception("盘前暂无当日涨停池");
                cursor = shiftYmd(cursor, -1);
                continue;
            }
            JSONObject hit = reusable(store, cursor);
            if (hit != null && cursor.equals(hit.optString("tradeDate", ""))) return hit;
            JSONObject mem = DAY_MEM.get(cursor);
            if (mem == null) {
                JSONObject f = cached(store);
                if (f != null && cursor.equals(f.optString("tradeDate", ""))) mem = f;
            }
            if (mem != null && stale == null) stale = mem;

            Pool zt;
            try {
                zt = fetchPool("getTopicZTPool", cursor, "fbt:asc");
            } catch (Exception e) {
                if (stale != null) return stale;
                throw e;
            }
            if (zt.list.isEmpty()) {
                if (!allowPrev) throw new Exception("该日没有涨停池数据");
                cursor = shiftYmd(cursor, -1);
                continue;
            }
            Pool zb;
            Pool dt;
            try { zb = fetchPool("getTopicZBPool", cursor, "fbt:asc"); } catch (Exception e) { zb = new Pool(); }
            try { dt = fetchPool("getTopicDTPool", cursor, "fund:asc"); } catch (Exception e) { dt = new Pool(); }
            /* 东财 qdate 在历史日期上也会返回最新交易日，不能拿它当 tradeDate；请求日有池就按请求日 */
            String tradeDate = cursor;
            Map<String, String[]> reasons = fetchReasons(tradeDate);
            JSONObject snap = buildSnapshot(zt, zb, dt, reasons, tradeDate);
            DAY_MEM.put(tradeDate, snap);
            if (tradeDate.equals(today)) {
                try { store.writeText("limit-latest.json", snap.toString()); } catch (Exception ignored) {}
            }
            return snap;
        }
        if (stale != null) return stale;
        throw new Exception("近 12 天没有可用涨停池数据");
    }

    /** 记录档位对应的交易日：盘前取上一交易日，其余取当天（周末/节假日自动回退） */
    static synchronized JSONObject dayForRecord(Store store, String recordId) throws Exception {
        String rid = recordId == null ? "" : recordId.trim();
        String dateYmd = ymd(new Date());
        int hh = 15, mm = 0;
        Matcher m = Pattern.compile("^(\\d{4})-(\\d{2})-(\\d{2})_(\\d{2})-(\\d{2})").matcher(rid);
        if (m.find()) {
            dateYmd = m.group(1) + m.group(2) + m.group(3);
            try {
                hh = Integer.parseInt(m.group(4));
                mm = Integer.parseInt(m.group(5));
            } catch (Exception ignored) {}
        }
        boolean preOpen = hh * 60 + mm < 9 * 60 + 30;
        String start = preOpen ? shiftYmd(dateYmd, -1) : dateYmd;
        return snapshotForDate(store, start, true);
    }

    static synchronized JSONObject refresh(Store store) throws Exception {
        JSONObject snap = snapshotForDate(store, ymd(new Date()), true);
        try { store.writeText("limit-latest.json", snap.toString()); } catch (Exception ignored) {}
        return snap;
    }

    private static JSONObject buildSnapshot(Pool zt, Pool zb, Pool dt,
                                            Map<String, String[]> reasons, String tradeDate) throws Exception {
        Log.i("FuyaoLimit", "date=" + tradeDate + " ZT=" + zt.list.size() + " ZB=" + zb.list.size()
                + " DT=" + dt.list.size() + " THS=" + reasons.size());
        JSONArray up = new JSONArray();
        JSONObject streakMap = new JSONObject();
        int maxStreak = 0;
        for (JSONObject r : zt.list) {
            JSONObject o = normUp(r, reasons);
            up.put(o);
            maxStreak = Math.max(maxStreak, o.optInt("streak", 1));
            try {
                JSONObject s = new JSONObject();
                s.put("streak", o.optInt("streak", 1));
                s.put("statLabel", o.optString("statLabel", ""));
                s.put("firstSealAt", o.optString("firstSealAt", ""));
                s.put("breakCount", o.optInt("breakCount", 0));
                s.put("sealFund", o.optDouble("sealFund", 0));
                s.put("reason", o.optString("reason", ""));
                streakMap.put(o.optString("code"), s);
            } catch (Exception ignored) {}
        }

        JSONArray broken = new JSONArray();
        for (JSONObject r : zb.list) broken.put(normBroken(r));
        JSONArray down = new JSONArray();
        for (JSONObject r : dt.list) down.put(normDown(r));

        // 同花顺原因拿不到时，用东财概念补「概念」列（取前两个，形如「量子科技+国产软件」）
        if (reasons.isEmpty() && up.length() > 0) {
            try {
                StringBuilder cds = new StringBuilder();
                for (int i = 0; i < up.length(); i++) {
                    if (i > 0) cds.append(',');
                    cds.append(up.getJSONObject(i).optString("code", ""));
                }
                JSONObject cm = Concepts.batch(cds.toString());
                for (int i = 0; i < up.length(); i++) {
                    JSONObject o = up.getJSONObject(i);
                    JSONObject c = cm.optJSONObject(o.optString("code", ""));
                    JSONArray arr = c == null ? null : c.optJSONArray("concepts");
                    if (arr == null || arr.length() == 0) continue;
                    StringBuilder rs = new StringBuilder(arr.optString(0, ""));
                    if (arr.length() > 1) rs.append("+").append(arr.optString(1, ""));
                    o.put("reason", rs.toString());
                }
            } catch (Exception e) {
                Log.w("FuyaoLimit", "concept fallback failed: " + e);
            }
        }

        int limitUp = up.length();
        int brokenCount = broken.length();
        int limitDown = down.length();
        double brokenRate = limitUp + brokenCount > 0 ? (brokenCount * 100.0 / (limitUp + brokenCount)) : 0;
        double sLimit = Math.min(limitUp / 100.0, 1) * 30;
        double sBroken = Math.max(0, 1 - (brokenRate / 100) / 0.5) * 20;
        double sStreak = Math.min(maxStreak / 7.0, 1) * 20;
        int score = (int) Math.round(sLimit + sBroken + sStreak + 15);
        String level = score >= 70 ? "强" : score >= 45 ? "中性" : "弱";

        JSONObject sentiment = new JSONObject();
        sentiment.put("limitUp", limitUp);
        sentiment.put("limitDown", limitDown);
        sentiment.put("brokenCount", brokenCount);
        sentiment.put("brokenRate", Math.round(brokenRate * 10) / 10.0);
        sentiment.put("maxStreak", maxStreak);
        sentiment.put("score", score);
        sentiment.put("level", level);
        sentiment.put("scoreParts", new JSONObject().put("limitUp", sLimit).put("broken", sBroken).put("streak", sStreak));

        Date now = new Date();
        String at = new SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.US).format(now);
        String id = new SimpleDateFormat("yyyy-MM-dd_HH-mm", Locale.US).format(now);

        JSONObject snap = new JSONObject();
        snap.put("v", 2);
        snap.put("id", id);
        snap.put("at", at);
        snap.put("capturedAt", at);
        snap.put("tradeDate", tradeDate);
        snap.put("sentiment", sentiment);
        snap.put("limitUp", up);
        snap.put("broken", broken);
        snap.put("limitDown", down);
        snap.put("streakMap", streakMap);
        return snap;
    }

    static JSONObject cached(Store store) {
        try {
            String s = store.readText("limit-latest.json");
            if (s == null || s.isEmpty()) return null;
            return new JSONObject(s);
        } catch (Exception e) {
            return null;
        }
    }

    private static JSONObject normUp(JSONObject r, Map<String, String[]> reasons) {
        JSONObject o = new JSONObject();
        try {
            String code = r.optString("c", "");
            int m = r.optInt("m", 0);
            o.put("code", code);
            o.put("market", m == 1 ? "sh" : m == 2 ? "bj" : "sz");
            o.put("name", r.optString("n", ""));
            o.put("price", r.optDouble("p", 0) / 1000.0);
            o.put("changePct", Math.round(r.optDouble("zdp", 0) * 100) / 100.0);
            o.put("streak", r.optInt("lbc", 1));
            o.put("firstSealAt", fmtTime(r.optInt("fbt", 0)));
            o.put("lastSealAt", fmtTime(r.optInt("lbt", 0)));
            o.put("sealFund", r.optDouble("fund", 0));
            o.put("breakCount", r.optInt("zbc", 0));
            o.put("turnover", Math.round(r.optDouble("hs", 0) * 100) / 100.0);
            o.put("amount", r.optDouble("amount", 0));
            o.put("floatCap", r.optDouble("ltsz", 0));
            o.put("industry", r.optString("hybk", "").trim());
            JSONObject tj = r.optJSONObject("zttj");
            int days = tj == null ? 0 : tj.optInt("days", 0);
            int boards = tj == null ? 0 : tj.optInt("ct", 0);
            o.put("statDays", days);
            o.put("statBoards", boards);
            o.put("statLabel", days > 0 && boards > 0 ? days + "天" + boards + "板" : "");
            double fund = r.optDouble("fund", 0);
            double ltsz = r.optDouble("ltsz", 0);
            o.put("sealRatio", ltsz > 0 ? Math.round(fund / ltsz * 10000) / 100.0 : 0);
            String[] rs = reasons.get(code);
            String reason = rs == null ? "" : rs[0];
            if (reason.isEmpty()) reason = r.optString("hybk", "").trim();
            o.put("reason", reason);
            o.put("boardType", rs == null ? "" : rs[1]);
            o.put("sucRate", rs == null || rs[2].isEmpty() ? null : Double.parseDouble(rs[2]));
        } catch (Exception ignored) {
        }
        return o;
    }

    private static JSONObject normBroken(JSONObject r) {
        JSONObject o = new JSONObject();
        try {
            int m = r.optInt("m", 0);
            o.put("code", r.optString("c", ""));
            o.put("market", m == 1 ? "sh" : m == 2 ? "bj" : "sz");
            o.put("name", r.optString("n", ""));
            o.put("price", r.optDouble("p", 0) / 1000.0);
            o.put("changePct", Math.round(r.optDouble("zdp", 0) * 100) / 100.0);
            o.put("turnover", Math.round(r.optDouble("hs", 0) * 100) / 100.0);
            o.put("firstSealAt", fmtTime(r.optInt("fbt", 0)));
            o.put("breakCount", r.optInt("zbc", 0));
            o.put("amplitude", Math.round(r.optDouble("zf", 0) * 100) / 100.0);
            o.put("industry", r.optString("hybk", "").trim());
            /* 炸板池没有 lbc：东财用 zttj.days 给当日连板高度（如 6 天/5 板 → 6 板），和电脑端盘中口径一致 */
            JSONObject tj = r.optJSONObject("zttj");
            int tjDays = tj == null ? 0 : tj.optInt("days", 0);
            o.put("streak", tjDays > 0 ? tjDays : r.optInt("lbc", 1));
        } catch (Exception ignored) {
        }
        return o;
    }

    private static JSONObject normDown(JSONObject r) {
        JSONObject o = new JSONObject();
        try {
            int m = r.optInt("m", 0);
            o.put("code", r.optString("c", ""));
            o.put("market", m == 1 ? "sh" : m == 2 ? "bj" : "sz");
            o.put("name", r.optString("n", ""));
            o.put("price", r.optDouble("p", 0) / 1000.0);
            o.put("changePct", Math.round(r.optDouble("zdp", 0) * 100) / 100.0);
            o.put("sealFund", r.optDouble("fund", 0));
            o.put("lastSealAt", fmtTime(r.optInt("lbt", 0)));
            o.put("days", r.optInt("days", 1));
            o.put("industry", r.optString("hybk", "").trim());
        } catch (Exception ignored) {
        }
        return o;
    }
}
