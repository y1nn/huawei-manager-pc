package com.huaweimanager.pro;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.ConnectException;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.net.UnknownHostException;
import java.nio.charset.StandardCharsets;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONObject;

@CapacitorPlugin(
    name = "HuaweiNet",
    permissions = {
        @Permission(
            alias = "notifications",
            strings = { Manifest.permission.POST_NOTIFICATIONS }
        )
    }
)
public class HuaweiNetPlugin extends Plugin {

    private static final Pattern SESSION_COOKIE_PATTERN =
        Pattern.compile("(?:^|[;,\\s])SessionID=([^;,\\r\\n]*)", Pattern.CASE_INSENSITIVE);

    private final ExecutorService executor = Executors.newFixedThreadPool(4);

    @Override
    protected void handleOnDestroy() {
        executor.shutdownNow();
        super.handleOnDestroy();
    }

    @PluginMethod
    public void routerRequest(PluginCall call) {
        final String urlStr = call.getString("url");
        if (urlStr == null || urlStr.trim().isEmpty()) {
            call.reject("Missing url parameter", "INVALID_URL");
            return;
        }

        final String methodRaw = call.getString("method", "GET");
        final String method = methodRaw != null ? methodRaw.trim().toUpperCase(Locale.US) : "GET";
        final JSObject headersObj = call.getObject("headers");
        final String body = call.getString("body");
        final Integer connectTimeoutBoxed = call.getInt("connectTimeoutMs", 4000);
        final Integer readTimeoutBoxed = call.getInt("readTimeoutMs", 5000);
        final int connectTimeoutMs = clamp(connectTimeoutBoxed != null ? connectTimeoutBoxed : 4000, 500, 15000);
        final int readTimeoutMs = clamp(readTimeoutBoxed != null ? readTimeoutBoxed : 5000, 500, 20000);

        executor.execute(() -> {
            HttpURLConnection conn = null;
            try {
                URL url = new URL(urlStr.trim());
                conn = (HttpURLConnection) url.openConnection();
                conn.setInstanceFollowRedirects(false);
                conn.setUseCaches(false);
                conn.setConnectTimeout(connectTimeoutMs);
                conn.setReadTimeout(readTimeoutMs);
                conn.setRequestMethod(method);
                conn.setRequestProperty("Accept", "*/*");
                conn.setRequestProperty("Connection", "close");

                boolean hasContentType = false;
                if (headersObj != null) {
                    Iterator<String> keys = headersObj.keys();
                    while (keys.hasNext()) {
                        String key = keys.next();
                        if (key == null) continue;
                        String val = headersObj.optString(key, null);
                        if (val != null) {
                            conn.setRequestProperty(key, val);
                            if ("content-type".equalsIgnoreCase(key)) {
                                hasContentType = true;
                            }
                        }
                    }
                }

                if ("POST".equals(method) || "PUT".equals(method) || "PATCH".equals(method)) {
                    conn.setDoOutput(true);
                    if (!hasContentType) {
                        conn.setRequestProperty("Content-Type", "application/xml; charset=UTF-8");
                    }
                    byte[] bodyBytes = body != null ? body.getBytes(StandardCharsets.UTF_8) : new byte[0];
                    conn.setFixedLengthStreamingMode(bodyBytes.length);
                    try (OutputStream os = conn.getOutputStream()) {
                        if (bodyBytes.length > 0) {
                            os.write(bodyBytes);
                        }
                        os.flush();
                    }
                }

                int status = conn.getResponseCode();
                InputStream stream = status >= 400 ? conn.getErrorStream() : conn.getInputStream();
                if (stream == null) {
                    stream = status >= 400 ? conn.getInputStream() : conn.getErrorStream();
                }
                String responseBody = readStreamUtf8(stream);

                String setCookie = null;
                String token = null;
                String tokenOne = null;
                String tokenTwo = null;

                Map<String, List<String>> headerFields = conn.getHeaderFields();
                if (headerFields != null) {
                    for (Map.Entry<String, List<String>> entry : headerFields.entrySet()) {
                        String headerName = entry.getKey();
                        List<String> values = entry.getValue();
                        if (headerName == null || values == null || values.isEmpty()) continue;

                        String lowerName = headerName.toLowerCase(Locale.US);
                        if ("set-cookie".equals(lowerName)) {
                            String extracted = extractSessionCookie(values);
                            if (extracted != null) {
                                setCookie = extracted;
                            }
                        } else if ("__requestverificationtoken".equals(lowerName)) {
                            token = firstNonEmpty(values);
                        } else if ("__requestverificationtokenone".equals(lowerName)) {
                            tokenOne = firstNonEmpty(values);
                        } else if ("__requestverificationtokentwo".equals(lowerName)) {
                            tokenTwo = firstNonEmpty(values);
                        }
                    }
                }

                JSObject result = new JSObject();
                result.put("status", status);
                result.put("body", responseBody);
                if (setCookie != null) result.put("setCookie", setCookie);
                if (token != null) result.put("token", token);
                if (tokenOne != null) result.put("tokenOne", tokenOne);
                if (tokenTwo != null) result.put("tokenTwo", tokenTwo);

                call.resolve(result);
            } catch (SocketTimeoutException e) {
                call.reject("Router request timed out", "TIMEOUT", e);
            } catch (IOException e) {
                call.reject(e.getMessage() != null ? e.getMessage() : "Router network error", "OFFLINE", e);
            } catch (Exception e) {
                call.reject(e.getMessage() != null ? e.getMessage() : "Unexpected error", "OFFLINE", e);
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
            }
        });
    }

    @PluginMethod
    public void tcpPing(PluginCall call) {
        final String host = call.getString("host");
        if (host == null || host.trim().isEmpty()) {
            JSObject result = new JSObject();
            result.put("ok", false);
            result.put("latencyMs", JSONObject.NULL);
            result.put("error", "INVALID_HOST");
            call.resolve(result);
            return;
        }

        final Integer portBoxed = call.getInt("port", 443);
        final Integer timeoutBoxed = call.getInt("timeoutMs", 3000);
        final int port = portBoxed != null ? portBoxed : 443;
        final int timeoutMs = clamp(timeoutBoxed != null ? timeoutBoxed : 3000, 500, 5000);

        if (port < 1 || port > 65535) {
            JSObject result = new JSObject();
            result.put("ok", false);
            result.put("latencyMs", JSONObject.NULL);
            result.put("error", "INVALID_PORT");
            call.resolve(result);
            return;
        }

        final String trimmedHost = host.trim();

        executor.execute(() -> {
            Socket socket = null;
            try {
                // Resolve DNS before timing so latency measures pure TCP SYN-ACK handshake
                InetAddress address = InetAddress.getByName(trimmedHost);
                socket = new Socket();
                long startNs = System.nanoTime();
                socket.connect(new InetSocketAddress(address, port), timeoutMs);
                long elapsedNs = System.nanoTime() - startNs;
                double latencyMs = Math.round((elapsedNs / 1_000_000.0) * 10.0) / 10.0;

                JSObject result = new JSObject();
                result.put("ok", true);
                result.put("latencyMs", latencyMs);
                call.resolve(result);
            } catch (SocketTimeoutException e) {
                resolvePingError(call, "TIMEOUT");
            } catch (ConnectException e) {
                resolvePingError(call, "REFUSED");
            } catch (UnknownHostException e) {
                resolvePingError(call, "DNS_ERROR");
            } catch (IOException e) {
                resolvePingError(call, "ERROR");
            } catch (Exception e) {
                resolvePingError(call, "ERROR");
            } finally {
                if (socket != null) {
                    try {
                        socket.close();
                    } catch (IOException ignored) {
                        // Ignore close errors
                    }
                }
            }
        });
    }

    @PluginMethod
    public void shareTextFile(PluginCall call) {
        final String rawFilename = call.getString("filename", "export.csv");
        final String content = call.getString("content", "");
        final String mimeType = call.getString("mimeType", "text/csv");
        final String title = call.getString("title", "Share file");

        final String safeFilename = sanitizeFilename(rawFilename);

        executor.execute(() -> {
            try {
                Context ctx = getContext();
                if (ctx == null) {
                    call.reject("Context unavailable", "UNAVAILABLE");
                    return;
                }

                File cacheDir = ctx.getCacheDir();
                File outFile = new File(cacheDir, safeFilename);
                try (FileOutputStream fos = new FileOutputStream(outFile)) {
                    byte[] bytes = (content != null ? content : "").getBytes(StandardCharsets.UTF_8);
                    fos.write(bytes);
                    fos.flush();
                }

                Uri uri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", outFile);
                Intent shareIntent = new Intent(Intent.ACTION_SEND);
                shareIntent.setType(mimeType != null && !mimeType.isEmpty() ? mimeType : "text/csv");
                shareIntent.putExtra(Intent.EXTRA_STREAM, uri);
                shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

                Intent chooser = Intent.createChooser(shareIntent, title != null ? title : "Share file");
                chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

                Activity activity = getActivity();
                if (activity == null) {
                    call.reject("Activity unavailable", "UNAVAILABLE");
                    return;
                }

                activity.runOnUiThread(() -> {
                    try {
                        activity.startActivity(chooser);
                        JSObject result = new JSObject();
                        result.put("ok", true);
                        call.resolve(result);
                    } catch (Exception e) {
                        call.reject(e.getMessage() != null ? e.getMessage() : "Failed to open share sheet", "SHARE_ERROR", e);
                    }
                });
            } catch (Exception e) {
                call.reject(e.getMessage() != null ? e.getMessage() : "Failed to prepare share file", "SHARE_ERROR", e);
            }
        });
    }

    @PluginMethod
    public void startBackgroundGuard(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.reject("Context unavailable", "UNAVAILABLE");
            return;
        }

        String routerHost = call.getString("routerHost");
        if (routerHost == null || routerHost.trim().isEmpty()) {
            JSObject result = new JSObject();
            result.put("ok", false);
            result.put("running", TowerGuardService.isRunning());
            result.put("error", "INVALID_ROUTER_HOST");
            call.resolve(result);
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
                requestPermissionForAlias("notifications", call, "notificationsPermissionCallback");
                return;
            }
        }

        launchTowerGuardService(ctx, call);
    }

    @PermissionCallback
    private void notificationsPermissionCallback(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.reject("Context unavailable", "UNAVAILABLE");
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
            && ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
            JSObject result = new JSObject();
            result.put("ok", false);
            result.put("running", TowerGuardService.isRunning());
            result.put("error", "NOTIFICATION_PERMISSION_REQUIRED");
            call.resolve(result);
            return;
        }

        launchTowerGuardService(ctx, call);
    }

    private void launchTowerGuardService(Context ctx, PluginCall call) {
        try {
            String routerHost = call.getString("routerHost", "192.168.8.1");
            String cookie = call.getString("cookie");
            String targetSubnet = call.getString("targetSubnet");
            Integer preferredEnodeb = call.getInt("preferredEnodeb");
            Integer preferredPci = call.getInt("preferredPci");
            Integer intervalBoxed = call.getInt("intervalSec", 15);
            int intervalSec = clamp(intervalBoxed != null ? intervalBoxed : 15, 10, 120);

            Intent intent = new Intent(ctx, TowerGuardService.class);
            intent.setAction(TowerGuardService.ACTION_START);
            intent.putExtra(TowerGuardService.EXTRA_ROUTER_HOST, routerHost != null ? routerHost.trim() : "192.168.8.1");
            if (cookie != null && !cookie.trim().isEmpty()) {
                intent.putExtra(TowerGuardService.EXTRA_COOKIE, cookie.trim());
            }
            if (targetSubnet != null && !targetSubnet.trim().isEmpty()) {
                intent.putExtra(TowerGuardService.EXTRA_TARGET_SUBNET, targetSubnet.trim());
            }
            if (preferredEnodeb != null && preferredEnodeb > 0) {
                intent.putExtra(TowerGuardService.EXTRA_PREFERRED_ENODEB, preferredEnodeb.intValue());
            }
            if (preferredPci != null && preferredPci >= 0) {
                intent.putExtra(TowerGuardService.EXTRA_PREFERRED_PCI, preferredPci.intValue());
            }
            intent.putExtra(TowerGuardService.EXTRA_INTERVAL_SEC, intervalSec);

            ContextCompat.startForegroundService(ctx, intent);

            JSObject result = new JSObject();
            result.put("ok", true);
            result.put("running", true);
            call.resolve(result);
        } catch (Exception e) {
            JSObject result = new JSObject();
            result.put("ok", false);
            result.put("running", TowerGuardService.isRunning());
            result.put("error", e.getMessage() != null ? e.getMessage() : "START_SERVICE_FAILED");
            call.resolve(result);
        }
    }

    @PluginMethod
    public void stopBackgroundGuard(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.reject("Context unavailable", "UNAVAILABLE");
            return;
        }

        try {
            Intent intent = new Intent(ctx, TowerGuardService.class);
            ctx.stopService(intent);
            TowerGuardService.markStopped();

            JSObject result = new JSObject();
            result.put("ok", true);
            result.put("running", false);
            call.resolve(result);
        } catch (Exception e) {
            JSObject result = new JSObject();
            result.put("ok", false);
            result.put("running", TowerGuardService.isRunning());
            result.put("error", e.getMessage() != null ? e.getMessage() : "STOP_SERVICE_FAILED");
            call.resolve(result);
        }
    }

    @PluginMethod
    public void getBackgroundGuardStatus(PluginCall call) {
        TowerGuardService.StatusSnapshot snap = TowerGuardService.getLastStatusSnapshot();
        JSObject result = new JSObject();
        result.put("running", snap.running);
        result.put("routerHost", snap.routerHost != null ? snap.routerHost : JSONObject.NULL);
        result.put("targetSubnet", snap.targetSubnet != null ? snap.targetSubnet : JSONObject.NULL);
        result.put("preferredEnodeb", snap.preferredEnodeb != null ? snap.preferredEnodeb : JSONObject.NULL);
        result.put("preferredPci", snap.preferredPci != null ? snap.preferredPci : JSONObject.NULL);
        result.put("lastEnodeb", snap.lastEnodeb != null ? snap.lastEnodeb : JSONObject.NULL);
        result.put("lastPci", snap.lastPci != null ? snap.lastPci : JSONObject.NULL);
        result.put("lastWanIp", snap.lastWanIp != null ? snap.lastWanIp : JSONObject.NULL);
        result.put("lastCheckAt", snap.lastCheckAt != null ? snap.lastCheckAt : JSONObject.NULL);
        result.put("alertCount", snap.alertCount);
        result.put("lastError", snap.lastError != null ? snap.lastError : JSONObject.NULL);
        call.resolve(result);
    }

    private static void resolvePingError(PluginCall call, String errorCode) {
        JSObject result = new JSObject();
        result.put("ok", false);
        result.put("latencyMs", JSONObject.NULL);
        result.put("error", errorCode);
        call.resolve(result);
    }

    private static String extractSessionCookie(List<String> setCookieValues) {
        String latest = null;
        for (String entry : setCookieValues) {
            if (entry == null) continue;
            Matcher matcher = SESSION_COOKIE_PATTERN.matcher(entry);
            while (matcher.find()) {
                String value = matcher.group(1);
                if (value != null) {
                    String trimmed = value.trim();
                    if (!trimmed.isEmpty() && !"\"\"".equals(trimmed) && !"deleted".equalsIgnoreCase(trimmed)) {
                        latest = "SessionID=" + trimmed;
                    }
                }
            }
        }
        return latest;
    }

    private static String firstNonEmpty(List<String> values) {
        for (String value : values) {
            if (value != null && !value.trim().isEmpty()) {
                return value.trim();
            }
        }
        return null;
    }

    private static String readStreamUtf8(InputStream stream) throws IOException {
        if (stream == null) return "";
        try (InputStream is = stream; ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[4096];
            int bytesRead;
            while ((bytesRead = is.read(buffer)) != -1) {
                baos.write(buffer, 0, bytesRead);
            }
            return new String(baos.toByteArray(), StandardCharsets.UTF_8);
        }
    }

    private static int clamp(int value, int min, int max) {
        return Math.max(min, Math.min(max, value));
    }

    private static String sanitizeFilename(String raw) {
        if (raw == null || raw.trim().isEmpty()) return "export.csv";
        String cleaned = raw.trim().replaceAll("[^a-zA-Z0-9._-]", "_");
        if (cleaned.isEmpty() || ".".equals(cleaned) || "..".equals(cleaned)) {
            return "export.csv";
        }
        return cleaned;
    }
}
