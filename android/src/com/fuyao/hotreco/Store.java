package com.fuyao.hotreco;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.JsonReader;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStreamWriter;
import java.io.Writer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;

/** 本地存储：一条记录一个 json 文件（与电脑版结构一致） */
class Store {

    final Context ctx;
    final File dir;

    Store(Context c) {
        ctx = c;
        dir = new File(c.getFilesDir(), "records");
        if (!dir.exists()) dir.mkdirs();
    }

    SharedPreferences prefs() {
        return ctx.getSharedPreferences("fuyao", Context.MODE_PRIVATE);
    }

    String key() {
        return prefs().getString("apiKey", "");
    }

    void setKey(String k) {
        prefs().edit().putString("apiKey", k == null ? "" : k.trim()).apply();
    }

    String keyHint() {
        String k = key();
        if (k.isEmpty()) return "";
        if (k.length() <= 12) return k.substring(0, 3) + "***";
        return k.substring(0, 6) + "…" + k.substring(k.length() - 4);
    }

    /** 新记录在前 */
    String[] ids() {
        String[] names = dir.list();
        if (names == null) return new String[0];
        List<String> list = new ArrayList<>();
        for (String n : names) {
            if (n.endsWith(".json") && !n.startsWith(".")) list.add(n.substring(0, n.length() - 5));
        }
        Collections.sort(list, Collections.reverseOrder());
        return list.toArray(new String[0]);
    }

    /**
     * 记录列表摘要（id / 时间 / 条数 / 类型），不读 rows。
     * 以前手机端 listRecords('all') 通过 JS 桥逐条 read 整份 JSON（上千条×20KB），
     * 启动时要跨桥传几十 MB 再整份解析，开屏会卡好几秒；改由原生流式只读到 rows 前，
     * 一次调用返回全部摘要。
     */
    String recordsMetaJson(int limit) {
        String[] ids = ids();
        int n = (limit <= 0 || limit > ids.length) ? ids.length : limit;
        JSONArray items = new JSONArray();
        for (int i = 0; i < n; i++) {
            String id = ids[i];
            String sheet = id, captured = id, reason = "";
            int count = 0;
            File f = new File(dir, id + ".json");
            try (JsonReader jr = new JsonReader(new BufferedReader(
                    new InputStreamReader(new FileInputStream(f), "UTF-8"), 2048))) {
                jr.beginObject();
                boolean gotCount = false;
                while (jr.hasNext()) {
                    String name = jr.nextName();
                    if ("sheetName".equals(name)) {
                        sheet = jr.nextString();
                    } else if ("capturedAt".equals(name)) {
                        captured = jr.nextString();
                    } else if ("reason".equals(name)) {
                        reason = jr.nextString();
                    } else if ("count".equals(name)) {
                        count = jr.nextInt();
                        gotCount = true;
                    } else if ("rows".equals(name)) {
                        if (gotCount) break; // rows 在最前面之外，拿到 count 就不用再往后扫了
                        jr.skipValue();
                    } else {
                        jr.skipValue();
                    }
                }
            } catch (Exception e) {
                // 单条文件损坏/格式异常不影响整个列表，退回用 id 作为时间
            }
            try {
                JSONObject o = new JSONObject();
                o.put("id", id);
                o.put("sheetName", sheet);
                o.put("capturedAt", captured);
                o.put("count", count);
                o.put("reason", reason);
                items.put(o);
            } catch (Exception ignored) {
            }
        }
        JSONObject out = new JSONObject();
        try {
            out.put("total", ids.length);
            out.put("items", items);
        } catch (Exception ignored) {
        }
        return out.toString();
    }

    String read(String id) {
        if (!safeId(id)) return null;
        File f = new File(dir, id + ".json");
        if (!f.exists()) return null;
        try (InputStream in = new FileInputStream(f)) {
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) bos.write(buf, 0, n);
            return bos.toString("UTF-8");
        } catch (Exception e) {
            return null;
        }
    }

    boolean write(String id, String json) {
        if (!safeId(id)) return false;
        if (isDeleted(id)) return false; // 用户手动删掉的档，云同步/补抓不得写回
        File f = new File(dir, id + ".json");
        File tmp = new File(dir, id + ".json.tmp");
        try (Writer w = new OutputStreamWriter(new FileOutputStream(tmp), "UTF-8")) {
            w.write(json);
            w.flush();
            return tmp.renameTo(f) || (f.delete() && tmp.renameTo(f));
        } catch (Exception e) {
            return false;
        }
    }

    /* ---------------- 删除墓碑 ----------------
       安卓端和 iOS 端一致：手动删除的记录 id 记到 filesDir/fuyao-del.json，
       Store.write() 遇到墓碑 id 直接拒绝写入，避免"删了又被云同步/整点补抓写回来"。 */

    private static final String DEL_FILE = "fuyao-del.json";

    java.util.Set<String> delSet() {
        java.util.Set<String> s = new java.util.LinkedHashSet<>();
        String txt = readText(DEL_FILE);
        if (txt != null && txt.length() > 0) {
            try {
                org.json.JSONArray a = new org.json.JSONArray(txt);
                for (int i = 0; i < a.length(); i++) {
                    String id = a.optString(i, "");
                    if (safeId(id)) s.add(id);
                }
            } catch (Exception ignored) {
            }
        }
        return s;
    }

    boolean isDeleted(String id) {
        return id != null && delSet().contains(id);
    }

    /** 把一组 id 记入墓碑，返回墓碑总数 */
    int delMark(List<String> ids) {
        java.util.Set<String> s = delSet();
        if (ids != null) {
            for (String id : ids) {
                if (safeId(id)) s.add(id);
            }
        }
        try {
            writeText(DEL_FILE, new org.json.JSONArray(s).toString());
        } catch (Exception ignored) {
        }
        return s.size();
    }

    /** 取消墓碑（用于"撤销删除"或整库重置） */
    int delClear(List<String> ids) {
        java.util.Set<String> s = delSet();
        if (ids == null || ids.isEmpty()) {
            s.clear();
        } else {
            for (String id : ids) s.remove(id);
        }
        try {
            writeText(DEL_FILE, new org.json.JSONArray(s).toString());
        } catch (Exception ignored) {
        }
        return s.size();
    }

    boolean safeId(String id) {
        return id != null && id.matches("^[0-9A-Za-z_\\-]{4,40}$");
    }

    long totalSize() {
        long s = 0;
        File[] fs = dir.listFiles();
        if (fs != null) for (File f : fs) s += f.length();
        return s;
    }

    List<String> idList() {
        return new ArrayList<>(Arrays.asList(ids()));
    }

    /** 小缓存文件（连板快照等），不放 records 目录，避免被当成记录 */
    boolean writeText(String name, String text) {
        try (Writer w = new OutputStreamWriter(new FileOutputStream(new File(ctx.getFilesDir(), name)), "UTF-8")) {
            w.write(text);
            w.flush();
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    String readText(String name) {
        File f = new File(ctx.getFilesDir(), name);
        if (!f.exists()) return "";
        try (InputStream in = new FileInputStream(f)) {
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) bos.write(buf, 0, n);
            return bos.toString("UTF-8");
        } catch (Exception e) {
            return "";
        }
    }

    /** 调试用：写到 Android/data/<包名>/files，adb 可直接 pull */
    boolean writeExternal(String name, String text) {
        try {
            File d = ctx.getExternalFilesDir(null);
            if (d == null) return false;
            if (!d.exists()) d.mkdirs();
            try (Writer w = new OutputStreamWriter(new FileOutputStream(new File(d, name)), "UTF-8")) {
                w.write(text);
                w.flush();
                return true;
            }
        } catch (Exception e) {
            return false;
        }
    }
}
