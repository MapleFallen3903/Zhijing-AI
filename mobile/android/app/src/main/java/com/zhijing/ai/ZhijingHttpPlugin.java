package com.zhijing.ai;

import android.content.Context;
import android.content.SharedPreferences;
import android.webkit.CookieManager;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "ZhijingHttp")
public class ZhijingHttpPlugin extends Plugin {
    private final ExecutorService pool = Executors.newCachedThreadPool();
    private final Map<String, HttpURLConnection> activeConnections = new ConcurrentHashMap<>();
    private final Set<String> cancelledStreams = ConcurrentHashMap.newKeySet();
    private final Object cookieLock = new Object();

    private SharedPreferences cookiePrefs() {
        return getContext().getSharedPreferences("zj_http_cookies", Context.MODE_PRIVATE);
    }

    private void storeCookies(String host, HttpURLConnection conn) {
        List<String> setCookies = null;
        for (Map.Entry<String, List<String>> entry : conn.getHeaderFields().entrySet()) {
            if (entry.getKey() != null && entry.getKey().equalsIgnoreCase("set-cookie")) {
                setCookies = entry.getValue();
                break;
            }
        }
        if (setCookies == null || setCookies.isEmpty()) return;

        synchronized (cookieLock) {
            try {
                String raw = cookiePrefs().getString("jar", "{}");
                JSONObject jar = new JSONObject(raw == null ? "{}" : raw);
                JSONObject hostJar = jar.optJSONObject(host);
                if (hostJar == null) hostJar = new JSONObject();

                for (String cookie : setCookies) {
                    String[] parts = cookie.split(";");
                    String first = parts[0].trim();
                    int eq = first.indexOf('=');
                    if (eq <= 0) continue;
                    String name = first.substring(0, eq).trim();
                    String value = first.substring(eq + 1).trim();
                    boolean remove = false;
                    for (int i = 1; i < parts.length; i++) {
                        String attr = parts[i].trim().toLowerCase();
                        if (attr.startsWith("max-age=")) {
                            try {
                                if (Long.parseLong(attr.substring(8).trim()) <= 0) remove = true;
                            } catch (NumberFormatException ignored) {}
                        }
                        if (attr.startsWith("expires=") && attr.contains("1970")) remove = true;
                    }
                    if (remove) {
                        hostJar.remove(name);
                    } else {
                        hostJar.put(name, value);
                    }
                }
                if (hostJar.length() == 0) {
                    jar.remove(host);
                } else {
                    jar.put(host, hostJar);
                }
                cookiePrefs().edit().putString("jar", jar.toString()).apply();
            } catch (Exception ignored) {}
        }
    }

    private String cookieHeader(String host) {
        synchronized (cookieLock) {
            try {
                JSONObject jar = new JSONObject(cookiePrefs().getString("jar", "{}"));
                JSONObject hostJar = jar.optJSONObject(host);
                if (hostJar == null) return null;
                StringBuilder sb = new StringBuilder();
                java.util.Iterator<String> keys = hostJar.keys();
                while (keys.hasNext()) {
                    String k = keys.next();
                    if (sb.length() > 0) sb.append("; ");
                    sb.append(k).append('=').append(hostJar.getString(k));
                }
                return sb.length() > 0 ? sb.toString() : null;
            } catch (Exception e) {
                return null;
            }
        }
    }

    private HttpURLConnection openConnection(String urlStr, String method, JSObject headers, String body, boolean isStream) throws IOException {
        HttpURLConnection conn = (HttpURLConnection) new URL(urlStr).openConnection();
        conn.setRequestMethod(method);
        conn.setConnectTimeout(15000);
        conn.setReadTimeout(isStream ? 180000 : 240000);
        conn.setUseCaches(false);
        conn.setInstanceFollowRedirects(true);

        boolean hasCookie = false;
        boolean hasContentType = false;
        boolean hasAccept = false;
        if (headers != null) {
            java.util.Iterator<String> keys = headers.keys();
            while (keys.hasNext()) {
                String k = keys.next();
                Object val = headers.opt(k);
                if (val == null) continue;
                String sv = String.valueOf(val);
                if (k.equalsIgnoreCase("cookie")) hasCookie = true;
                if (k.equalsIgnoreCase("content-type")) hasContentType = true;
                if (k.equalsIgnoreCase("accept")) hasAccept = true;
                conn.setRequestProperty(k, sv);
            }
        }
        if (!hasCookie) {
            String host = new URL(urlStr).getHost();
            String ch = cookieHeader(host);
            if (ch != null) conn.setRequestProperty("Cookie", ch);
        }
        if (!hasAccept) {
            conn.setRequestProperty("Accept", "application/json, text/plain, */*");
        }

        if (body != null && !method.equals("GET") && !method.equals("HEAD")) {
            conn.setDoOutput(true);
            if (!hasContentType) conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");
            byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
            conn.setFixedLengthStreamingMode(bytes.length);
            try (OutputStream os = conn.getOutputStream()) {
                os.write(bytes);
            }
        }
        return conn;
    }

    private String readAll(InputStream is) throws IOException {
        if (is == null) return "";
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = is.read(buf)) != -1) {
            out.write(buf, 0, n);
        }
        return out.toString(StandardCharsets.UTF_8.name());
    }

    private JSObject headersToJs(Map<String, List<String>> fields) {
        JSObject result = new JSObject();
        for (Map.Entry<String, List<String>> e : fields.entrySet()) {
            if (e.getKey() != null && e.getValue() != null) {
                result.put(e.getKey(), String.join(", ", e.getValue()));
            }
        }
        return result;
    }

    @PluginMethod
    public void request(PluginCall call) {
        final String url = call.getString("url");
        if (url == null) {
            call.reject("Missing url");
            return;
        }
        final String method = call.getString("method", "GET").toUpperCase();
        final JSObject headers = call.getObject("headers", new JSObject());
        final String body = call.getString("body", null);

        pool.execute(() -> {
            HttpURLConnection conn = null;
            try {
                conn = openConnection(url, method, headers, body, false);
                int status = conn.getResponseCode();
                storeCookies(new URL(url).getHost(), conn);
                InputStream stream = status >= 400 ? conn.getErrorStream() : conn.getInputStream();
                if (stream == null) stream = conn.getErrorStream();
                String text = readAll(stream);
                JSObject ret = new JSObject();
                ret.put("status", status);
                ret.put("body", text);
                ret.put("headers", headersToJs(conn.getHeaderFields()));
                call.resolve(ret);
            } catch (Exception e) {
                call.reject(e.getMessage() != null ? e.getMessage() : "Network error", e);
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    private void emit(String streamId, String type, Integer status, String data, String message) {
        JSObject payload = new JSObject();
        payload.put("streamId", streamId);
        payload.put("type", type);
        if (status != null) payload.put("status", status);
        if (data != null) payload.put("data", data);
        if (message != null) payload.put("message", message);
        notifyListeners("streamEvent", payload, false);
    }

    @PluginMethod
    public void streamRequest(PluginCall call) {
        final String streamId = call.getString("streamId");
        final String url = call.getString("url");
        if (streamId == null || url == null) {
            call.reject("Missing streamId or url");
            return;
        }
        final String method = call.getString("method", "POST").toUpperCase();
        final JSObject headers = call.getObject("headers", new JSObject());
        final String body = call.getString("body", null);
        cancelledStreams.remove(streamId);
        call.resolve();

        pool.execute(() -> {
            HttpURLConnection conn = null;
            try {
                conn = openConnection(url, method, headers, body, true);
                activeConnections.put(streamId, conn);
                int status = conn.getResponseCode();
                storeCookies(new URL(url).getHost(), conn);

                if (cancelledStreams.contains(streamId)) {
                    emit(streamId, "cancelled", null, null, null);
                    return;
                }

                if (status >= 200 && status < 300) {
                    emit(streamId, "start", status, null, null);
                    StringBuilder pending = new StringBuilder();
                    long lastFlush = System.currentTimeMillis();
                    try (InputStreamReader reader = new InputStreamReader(new java.io.BufferedInputStream(conn.getInputStream()), StandardCharsets.UTF_8)) {
                        char[] buf = new char[2048];
                        int n;
                        while (!cancelledStreams.contains(streamId) && (n = reader.read(buf)) != -1) {
                            pending.append(buf, 0, n);
                            long now = System.currentTimeMillis();
                            if (pending.length() >= 160 || now - lastFlush >= 40) {
                                emit(streamId, "chunk", null, pending.toString(), null);
                                pending.setLength(0);
                                lastFlush = now;
                            }
                        }
                    }
                    if (cancelledStreams.contains(streamId)) {
                        emit(streamId, "cancelled", null, null, null);
                    } else {
                        if (pending.length() > 0) emit(streamId, "chunk", null, pending.toString(), null);
                        emit(streamId, "end", null, null, null);
                    }
                } else {
                    InputStream stream = conn.getErrorStream();
                    if (stream == null) stream = conn.getInputStream();
                    String text = readAll(stream);
                    emit(streamId, "httpError", status, text, null);
                }
            } catch (Exception e) {
                if (cancelledStreams.contains(streamId)) {
                    emit(streamId, "cancelled", null, null, null);
                } else {
                    emit(streamId, "networkError", null, null, e.getMessage() != null ? e.getMessage() : String.valueOf(e));
                }
            } finally {
                activeConnections.remove(streamId);
                cancelledStreams.remove(streamId);
                if (conn != null) conn.disconnect();
            }
        });
    }

    @PluginMethod
    public void cancelStream(PluginCall call) {
        String streamId = call.getString("streamId");
        if (streamId != null) {
            cancelledStreams.add(streamId);
            HttpURLConnection conn = activeConnections.get(streamId);
            if (conn != null) conn.disconnect();
        }
        call.resolve();
    }

    @PluginMethod
    public void clearCookies(PluginCall call) {
        synchronized (cookieLock) {
            cookiePrefs().edit().remove("jar").apply();
        }
        getActivity().runOnUiThread(() -> {
            CookieManager.getInstance().removeAllCookies(null);
            CookieManager.getInstance().flush();
            call.resolve();
        });
    }
}
