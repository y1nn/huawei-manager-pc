package com.huaweimanager.pro;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class TowerGuardService extends Service {

    public static final String ACTION_START = "com.huaweimanager.pro.action.START_TOWER_GUARD";
    public static final String ACTION_STOP = "com.huaweimanager.pro.action.STOP_TOWER_GUARD";

    public static final String EXTRA_ROUTER_HOST = "routerHost";
    public static final String EXTRA_COOKIE = "cookie";
    public static final String EXTRA_TARGET_SUBNET = "targetSubnet";
    public static final String EXTRA_PREFERRED_ENODEB = "preferredEnodeb";
    public static final String EXTRA_PREFERRED_PCI = "preferredPci";
    public static final String EXTRA_INTERVAL_SEC = "intervalSec";

    public static final String CHANNEL_STATUS = "tower_guard_status";
    public static final String CHANNEL_ALERTS = "tower_guard_alerts";

    private static final int STATUS_NOTIFICATION_ID = 2101;
    private static final int ALERT_TOWER_NOTIFICATION_ID = 2102;
    private static final int ALERT_IP_NOTIFICATION_ID = 2103;
    private static final int ALERT_ROUTER_NOTIFICATION_ID = 2104;

    private static final int CONNECT_TIMEOUT_MS = 3000;
    private static final int READ_TIMEOUT_MS = 4000;
    private static final int DEFAULT_INTERVAL_SEC = 15;
    private static final int MIN_INTERVAL_SEC = 10;
    private static final int MAX_INTERVAL_SEC = 120;
    private static final int HYSTERESIS_THRESHOLD = 3;

    private static final Pattern HEX_LETTERS_PATTERN = Pattern.compile("[a-fA-F]");
    private static final Pattern IPV4_PATTERN = Pattern.compile("^\\d{1,3}(\\.\\d{1,3}){3}$");
    private static final Pattern ERROR_CODE_PATTERN =
        Pattern.compile("<error>[\\s\\S]*?<code>\\s*([^<\\s]+)\\s*</code>", Pattern.CASE_INSENSITIVE);

    public static final class StatusSnapshot {
        public final boolean running;
        public final String routerHost;
        public final String targetSubnet;
        public final Integer preferredEnodeb;
        public final Integer preferredPci;
        public final Integer lastEnodeb;
        public final Integer lastPci;
        public final String lastWanIp;
        public final Long lastCheckAt;
        public final int alertCount;
        public final String lastError;

        public StatusSnapshot(
            boolean running,
            String routerHost,
            String targetSubnet,
            Integer preferredEnodeb,
            Integer preferredPci,
            Integer lastEnodeb,
            Integer lastPci,
            String lastWanIp,
            Long lastCheckAt,
            int alertCount,
            String lastError
        ) {
            this.running = running;
            this.routerHost = routerHost;
            this.targetSubnet = targetSubnet;
            this.preferredEnodeb = preferredEnodeb;
            this.preferredPci = preferredPci;
            this.lastEnodeb = lastEnodeb;
            this.lastPci = lastPci;
            this.lastWanIp = lastWanIp;
            this.lastCheckAt = lastCheckAt;
            this.alertCount = alertCount;
            this.lastError = lastError;
        }
    }

    private static final Object STATE_LOCK = new Object();
    private static volatile boolean sRunning = false;
    private static String sRouterHost = null;
    private static String sTargetSubnet = null;
    private static Integer sPreferredEnodeb = null;
    private static Integer sPreferredPci = null;
    private static Integer sLastEnodeb = null;
    private static Integer sLastPci = null;
    private static String sLastWanIp = null;
    private static Long sLastCheckAt = null;
    private static int sAlertCount = 0;
    private static String sLastError = null;

    public static boolean isRunning() {
        return sRunning;
    }

    public static StatusSnapshot getLastStatusSnapshot() {
        synchronized (STATE_LOCK) {
            return new StatusSnapshot(
                sRunning,
                sRouterHost,
                sTargetSubnet,
                sPreferredEnodeb,
                sPreferredPci,
                sLastEnodeb,
                sLastPci,
                sLastWanIp,
                sLastCheckAt,
                sAlertCount,
                sLastError
            );
        }
    }

    public static void markStopped() {
        synchronized (STATE_LOCK) {
            sRunning = false;
        }
    }

    private ScheduledExecutorService scheduler;
    private ScheduledFuture<?> pollFuture;

    private volatile String routerHost = "192.168.8.1";
    private volatile String sessionCookie = null;
    private volatile String targetSubnet = null;
    private volatile Integer preferredEnodeb = null;
    private volatile Integer preferredPci = null;
    private volatile int intervalSec = DEFAULT_INTERVAL_SEC;

    private int consecutiveTowerDriftPolls = 0;
    private boolean towerAlertActive = false;
    private String lastAlertedTowerKey = null;

    private boolean ipAlertActive = false;
    private String lastAlertedWanIp = null;

    private int consecutiveUnreachablePolls = 0;
    private boolean unreachableAlertActive = false;
    private boolean authAlertActive = false;

    @Override
    public void onCreate() {
        super.onCreate();
        ensureNotificationChannels();
        scheduler = Executors.newSingleThreadScheduledExecutor(r -> {
            Thread t = new Thread(r, "TowerGuardPoller");
            t.setDaemon(true);
            return t;
        });
    }

    @Override
    public int onStartCommand(@Nullable Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            stopGuardAndSelf();
            return START_NOT_STICKY;
        }

        if (intent != null) {
            String hostExtra = intent.getStringExtra(EXTRA_ROUTER_HOST);
            if (hostExtra != null && !hostExtra.trim().isEmpty()) {
                routerHost = normalizeHost(hostExtra);
            }

            String cookieExtra = intent.getStringExtra(EXTRA_COOKIE);
            sessionCookie = (cookieExtra != null && !cookieExtra.trim().isEmpty()) ? cookieExtra.trim() : null;

            String subnetExtra = intent.getStringExtra(EXTRA_TARGET_SUBNET);
            targetSubnet = (subnetExtra != null && !subnetExtra.trim().isEmpty()) ? subnetExtra.trim() : null;

            if (intent.hasExtra(EXTRA_PREFERRED_ENODEB)) {
                int val = intent.getIntExtra(EXTRA_PREFERRED_ENODEB, -1);
                preferredEnodeb = val > 0 ? val : null;
            } else {
                preferredEnodeb = null;
            }

            if (intent.hasExtra(EXTRA_PREFERRED_PCI)) {
                int val = intent.getIntExtra(EXTRA_PREFERRED_PCI, -1);
                preferredPci = val >= 0 ? val : null;
            } else {
                preferredPci = null;
            }

            int rawInterval = intent.getIntExtra(EXTRA_INTERVAL_SEC, DEFAULT_INTERVAL_SEC);
            intervalSec = clamp(rawInterval, MIN_INTERVAL_SEC, MAX_INTERVAL_SEC);
        }

        resetRuntimeCounters();

        synchronized (STATE_LOCK) {
            sRunning = true;
            sRouterHost = routerHost;
            sTargetSubnet = targetSubnet;
            sPreferredEnodeb = preferredEnodeb;
            sPreferredPci = preferredPci;
            sLastEnodeb = null;
            sLastPci = null;
            sLastWanIp = null;
            sLastCheckAt = null;
            sAlertCount = 0;
            sLastError = null;
        }

        Notification initialNotification = buildStatusNotification(
            "جارٍ فحص البرج وعنوان IP (" + routerHost + ")..."
        );
        startAsForeground(initialNotification);
        startPollingLoop();

        return START_REDELIVER_INTENT;
    }

    @Override
    public void onDestroy() {
        stopPollingLoop();
        if (scheduler != null) {
            scheduler.shutdownNow();
            scheduler = null;
        }
        synchronized (STATE_LOCK) {
            sRunning = false;
        }
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void resetRuntimeCounters() {
        consecutiveTowerDriftPolls = 0;
        towerAlertActive = false;
        lastAlertedTowerKey = null;
        ipAlertActive = false;
        lastAlertedWanIp = null;
        consecutiveUnreachablePolls = 0;
        unreachableAlertActive = false;
        authAlertActive = false;
    }

    private void startAsForeground(Notification notification) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ServiceCompat.startForeground(
                this,
                STATUS_NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
            );
        } else {
            startForeground(STATUS_NOTIFICATION_ID, notification);
        }
    }

    private void stopGuardAndSelf() {
        stopPollingLoop();
        synchronized (STATE_LOCK) {
            sRunning = false;
        }
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    private void startPollingLoop() {
        stopPollingLoop();
        if (scheduler == null || scheduler.isShutdown()) {
            scheduler = Executors.newSingleThreadScheduledExecutor(r -> {
                Thread t = new Thread(r, "TowerGuardPoller");
                t.setDaemon(true);
                return t;
            });
        }
        pollFuture = scheduler.scheduleWithFixedDelay(
            this::pollOnceSafe,
            0,
            intervalSec,
            TimeUnit.SECONDS
        );
    }

    private void stopPollingLoop() {
        if (pollFuture != null) {
            pollFuture.cancel(true);
            pollFuture = null;
        }
    }

    private void pollOnceSafe() {
        if (!sRunning) {
            return;
        }
        try {
            pollOnce();
        } catch (Throwable t) {
            handleUnreachableError(t.getMessage() != null ? t.getMessage() : "Poll error");
        }
    }

    private void pollOnce() {
        final String host = routerHost;
        final String cookie = sessionCookie;
        final long now = System.currentTimeMillis();

        String signalXml;
        String statusXml;
        try {
            signalXml = fetchRouterXml(host, "/api/device/signal", cookie);
            statusXml = fetchRouterXml(host, "/api/monitoring/status", cookie);
        } catch (IOException e) {
            handleUnreachableError(e.getMessage() != null ? e.getMessage() : "Router unreachable");
            return;
        }

        String signalErr = extractErrorCode(signalXml);
        String statusErr = extractErrorCode(statusXml);
        if ("100003".equals(signalErr) || "100003".equals(statusErr)) {
            handleAuthExpired(now);
            return;
        }

        Long cellId = parseCellId(extractXmlTag(signalXml, "cell_id"));
        Integer currentEnodeb = (cellId != null && cellId >= 256L) ? (int) (cellId / 256L) : null;

        String pciRaw = firstNonEmpty(
            extractXmlTag(signalXml, "pci"),
            extractXmlTag(signalXml, "sc"),
            extractXmlTag(signalXml, "pcell_pci")
        );
        Integer currentPci = parseIntegerSafe(pciRaw);

        String wanIpRaw = firstNonEmpty(
            extractXmlTag(statusXml, "WanIPAddress"),
            extractXmlTag(statusXml, "wan_ip_address")
        );
        String currentWanIp = pickIpv4(wanIpRaw);

        // Many Huawei models (e.g. B525s-65a) expose WanIPAddress on /api/device/information
        if (currentWanIp == null) {
            try {
                String infoXml = fetchRouterXml(host, "/api/device/information", cookie);
                String infoErr = extractErrorCode(infoXml);
                if ("100003".equals(infoErr)) {
                    handleAuthExpired(now);
                    return;
                }
                String infoIpRaw = firstNonEmpty(
                    extractXmlTag(infoXml, "WanIPAddress"),
                    extractXmlTag(infoXml, "SecondWanIPAddress"),
                    extractXmlTag(infoXml, "wan_ip_address")
                );
                currentWanIp = pickIpv4(infoIpRaw);
            } catch (IOException ignored) {
                // Best-effort fallback; do not override healthy signal/status poll
            }
        }

        consecutiveUnreachablePolls = 0;
        unreachableAlertActive = false;
        authAlertActive = false;

        synchronized (STATE_LOCK) {
            sLastEnodeb = currentEnodeb;
            sLastPci = currentPci;
            sLastWanIp = currentWanIp;
            sLastCheckAt = now;
            sLastError = null;
        }

        evaluateTowerDrift(currentEnodeb, currentPci);
        evaluateWanIpDrift(currentWanIp);

        String statusLine = formatStatusLine(currentEnodeb, currentPci, currentWanIp);
        updateStatusNotification(statusLine);
    }

    private void evaluateTowerDrift(@Nullable Integer currentEnodeb, @Nullable Integer currentPci) {
        final Integer prefEnodeb = preferredEnodeb;
        final Integer prefPci = preferredPci;

        boolean hasPreferred = (prefEnodeb != null && prefEnodeb > 0) || (prefPci != null && prefPci >= 0);
        if (!hasPreferred) {
            consecutiveTowerDriftPolls = 0;
            towerAlertActive = false;
            lastAlertedTowerKey = null;
            return;
        }

        boolean hasComparableReading = false;
        boolean mismatch = false;

        if (prefEnodeb != null && prefEnodeb > 0 && currentEnodeb != null) {
            hasComparableReading = true;
            if (!prefEnodeb.equals(currentEnodeb)) {
                mismatch = true;
            }
        }
        if (prefPci != null && prefPci >= 0 && currentPci != null) {
            hasComparableReading = true;
            if (!prefPci.equals(currentPci)) {
                mismatch = true;
            }
        }

        if (!hasComparableReading) {
            return;
        }

        if (mismatch) {
            consecutiveTowerDriftPolls++;
            if (consecutiveTowerDriftPolls >= HYSTERESIS_THRESHOLD) {
                String currentKey = (currentEnodeb != null ? currentEnodeb : "?") + ":" + (currentPci != null ? currentPci : "?");
                if (!towerAlertActive || !currentKey.equals(lastAlertedTowerKey)) {
                    towerAlertActive = true;
                    lastAlertedTowerKey = currentKey;
                    incrementAlertCount();
                    String title = "تنبيه تغيّر البرج";
                    String body = "انتقل الراوتر إلى eNodeB: "
                        + (currentEnodeb != null ? currentEnodeb : "—")
                        + " · PCI: "
                        + (currentPci != null ? currentPci : "—")
                        + " (المفضّل: "
                        + (prefEnodeb != null ? prefEnodeb : "—")
                        + " / PCI "
                        + (prefPci != null ? prefPci : "—")
                        + ")";
                    postAlertNotification(ALERT_TOWER_NOTIFICATION_ID, title, body);
                }
            }
        } else {
            consecutiveTowerDriftPolls = 0;
            towerAlertActive = false;
            lastAlertedTowerKey = null;
        }
    }

    private void evaluateWanIpDrift(@Nullable String currentWanIp) {
        final String subnet = targetSubnet;
        if (subnet == null || subnet.trim().isEmpty() || currentWanIp == null || currentWanIp.isEmpty()) {
            return;
        }

        if (!matchesTargetSubnet(currentWanIp, subnet)) {
            if (!ipAlertActive || !currentWanIp.equals(lastAlertedWanIp)) {
                ipAlertActive = true;
                lastAlertedWanIp = currentWanIp;
                incrementAlertCount();
                String title = "تنبيه تغيّر نطاق IP";
                String body = "عنوان IP الحالي (" + currentWanIp + ") خارج النطاق المستهدف (" + subnet + ")";
                postAlertNotification(ALERT_IP_NOTIFICATION_ID, title, body);
            }
        } else {
            ipAlertActive = false;
            lastAlertedWanIp = null;
        }
    }

    private void handleAuthExpired(long now) {
        synchronized (STATE_LOCK) {
            sLastCheckAt = now;
            sLastError = "AUTH_REQUIRED (100003)";
        }
        if (!authAlertActive) {
            authAlertActive = true;
            incrementAlertCount();
            postAlertNotification(
                ALERT_ROUTER_NOTIFICATION_ID,
                "انتهت جلسة الراوتر",
                "رمز الخطأ 100003: يرجى فتح التطبيق وتجديد تسجيل الدخول لاستئناف مراقبة البرج والـ IP."
            );
        }
        updateStatusNotification("انتهت جلسة الراوتر (100003) · يرجى إعادة تسجيل الدخول");
    }

    private void handleUnreachableError(String message) {
        long now = System.currentTimeMillis();
        consecutiveUnreachablePolls++;
        synchronized (STATE_LOCK) {
            sLastCheckAt = now;
            sLastError = "ROUTER_UNREACHABLE: " + message;
        }
        if (consecutiveUnreachablePolls >= HYSTERESIS_THRESHOLD && !unreachableAlertActive) {
            unreachableAlertActive = true;
            incrementAlertCount();
            postAlertNotification(
                ALERT_ROUTER_NOTIFICATION_ID,
                "انقطاع الاتصال بالراوتر",
                "تعذر الوصول إلى الراوتر (" + routerHost + ") لـ " + HYSTERESIS_THRESHOLD + " محاولات متتالية."
            );
        }
        updateStatusNotification("تعذر الوصول للراوتر (" + routerHost + ") · محاولة #" + consecutiveUnreachablePolls);
    }

    private void incrementAlertCount() {
        synchronized (STATE_LOCK) {
            sAlertCount++;
        }
    }

    private String fetchRouterXml(String host, String path, @Nullable String cookie) throws IOException {
        HttpURLConnection conn = null;
        try {
            URL url = new URL("http://" + host + path);
            conn = (HttpURLConnection) url.openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setUseCaches(false);
            conn.setConnectTimeout(CONNECT_TIMEOUT_MS);
            conn.setReadTimeout(READ_TIMEOUT_MS);
            conn.setRequestMethod("GET");
            conn.setRequestProperty("Accept", "*/*");
            conn.setRequestProperty("Connection", "close");
            conn.setRequestProperty("Origin", "http://" + host);
            conn.setRequestProperty("Referer", "http://" + host + "/html/home.html");
            if (cookie != null && !cookie.isEmpty()) {
                conn.setRequestProperty("Cookie", cookie);
            }

            int status = conn.getResponseCode();
            InputStream stream = status >= 400 ? conn.getErrorStream() : conn.getInputStream();
            if (stream == null) {
                stream = status >= 400 ? conn.getInputStream() : conn.getErrorStream();
            }
            return readStreamUtf8(stream);
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
    }

    private void ensureNotificationChannels() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return;
        }
        NotificationManager manager = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (manager == null) {
            return;
        }

        NotificationChannel statusChannel = new NotificationChannel(
            CHANNEL_STATUS,
            "حارس البرج (حالة المراقبة)",
            NotificationManager.IMPORTANCE_LOW
        );
        statusChannel.setDescription("إشعار مستمر صامت يعرض حالة البرج وعنوان IP في الخلفية");
        statusChannel.setSound(null, null);
        statusChannel.enableVibration(false);
        statusChannel.setShowBadge(false);
        manager.createNotificationChannel(statusChannel);

        NotificationChannel alertsChannel = new NotificationChannel(
            CHANNEL_ALERTS,
            "تنبيهات حارس البرج والـ IP",
            NotificationManager.IMPORTANCE_HIGH
        );
        alertsChannel.setDescription("تنبيهات فورية عند تغير البرج أو خروج IP عن النطاق أو فقدان الاتصال");
        alertsChannel.enableVibration(true);
        alertsChannel.setShowBadge(true);
        manager.createNotificationChannel(alertsChannel);
    }

    private Notification buildStatusNotification(String contentText) {
        PendingIntent openPending = createOpenAppPendingIntent(0);

        Intent stopIntent = new Intent(this, TowerGuardService.class);
        stopIntent.setAction(ACTION_STOP);
        PendingIntent stopPending = PendingIntent.getService(
            this,
            1,
            stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        return new NotificationCompat.Builder(this, CHANNEL_STATUS)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle("حارس البرج والـ IP نشط")
            .setContentText(contentText)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(contentText))
            .setContentIntent(openPending)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .addAction(android.R.drawable.ic_menu_close_clear_cancel, "إيقاف المراقبة", stopPending)
            .build();
    }

    private void updateStatusNotification(String contentText) {
        if (!canPostNotifications()) {
            return;
        }
        NotificationManager manager = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (manager != null) {
            try {
                manager.notify(STATUS_NOTIFICATION_ID, buildStatusNotification(contentText));
            } catch (SecurityException ignored) {
                // Ignore if notification permission was revoked at runtime
            }
        }
    }

    private void postAlertNotification(int notificationId, String title, String body) {
        if (!canPostNotifications()) {
            return;
        }
        NotificationManager manager = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (manager == null) {
            return;
        }

        Notification alert = new NotificationCompat.Builder(this, CHANNEL_ALERTS)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setContentIntent(createOpenAppPendingIntent(notificationId))
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setDefaults(NotificationCompat.DEFAULT_ALL)
            .build();

        try {
            manager.notify(notificationId, alert);
        } catch (SecurityException ignored) {
            // Ignore if notification permission was revoked at runtime
        }
    }

    private PendingIntent createOpenAppPendingIntent(int requestCode) {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(
            this,
            requestCode,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private boolean canPostNotifications() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                == PackageManager.PERMISSION_GRANTED;
        }
        return true;
    }

    private static String formatStatusLine(
        @Nullable Integer enodeb,
        @Nullable Integer pci,
        @Nullable String wanIp
    ) {
        String eStr = enodeb != null ? String.valueOf(enodeb) : "—";
        String pStr = pci != null ? String.valueOf(pci) : "—";
        String ipStr = (wanIp != null && !wanIp.isEmpty()) ? wanIp : "—";
        return "eNodeB: " + eStr + " · PCI: " + pStr + " · IP: " + ipStr;
    }

    /**
     * Strict octet-boundary subnet matcher (e.g. "10.87.*" matches "10.87.x.x",
     * while "10.8.*" or "10.8" NEVER matches "10.87.x.x").
     */
    static boolean matchesTargetSubnet(String ip, String targetSubnet) {
        if (targetSubnet == null || targetSubnet.trim().isEmpty()) {
            return true;
        }
        if (ip == null || !IPV4_PATTERN.matcher(ip.trim()).matches()) {
            return false;
        }

        String cleanedTarget = targetSubnet.trim();
        while (cleanedTarget.endsWith(".*") || cleanedTarget.endsWith(".")) {
            if (cleanedTarget.endsWith(".*")) {
                cleanedTarget = cleanedTarget.substring(0, cleanedTarget.length() - 2);
            } else {
                cleanedTarget = cleanedTarget.substring(0, cleanedTarget.length() - 1);
            }
        }
        if (cleanedTarget.isEmpty() || "*".equals(cleanedTarget)) {
            return true;
        }

        String[] rawTargetParts = cleanedTarget.split("\\.");
        List<String> targetOctets = new ArrayList<>();
        for (String part : rawTargetParts) {
            String trimmed = part.trim();
            if (!trimmed.isEmpty()) {
                targetOctets.add(trimmed);
            }
        }
        if (targetOctets.isEmpty() || targetOctets.size() > 4) {
            return false;
        }

        String[] ipParts = ip.trim().split("\\.");
        if (ipParts.length != 4) {
            return false;
        }

        for (int i = 0; i < targetOctets.size(); i++) {
            String expected = targetOctets.get(i);
            if ("*".equals(expected)) {
                continue;
            }
            if (!expected.equals(ipParts[i])) {
                return false;
            }
        }
        return true;
    }

    @Nullable
    static Long parseCellId(@Nullable String raw) {
        if (raw == null) return null;
        String cleaned = raw.trim();
        if (cleaned.isEmpty()) return null;
        try {
            if (cleaned.startsWith("0x") || cleaned.startsWith("0X")) {
                return Long.parseLong(cleaned.substring(2), 16);
            }
            if (HEX_LETTERS_PATTERN.matcher(cleaned).find()) {
                return Long.parseLong(cleaned, 16);
            }
            return Long.parseLong(cleaned, 10);
        } catch (NumberFormatException e) {
            return null;
        }
    }

    @Nullable
    private static Integer parseIntegerSafe(@Nullable String raw) {
        if (raw == null) return null;
        String cleaned = raw.trim();
        if (cleaned.isEmpty()) return null;
        try {
            return Integer.parseInt(cleaned, 10);
        } catch (NumberFormatException e) {
            return null;
        }
    }

    @Nullable
    private static String extractErrorCode(@Nullable String xml) {
        if (xml == null || xml.isEmpty()) return null;
        Matcher m = ERROR_CODE_PATTERN.matcher(xml);
        if (m.find()) {
            return m.group(1);
        }
        return null;
    }

    @Nullable
    private static String extractXmlTag(@Nullable String xml, String tagName) {
        if (xml == null || xml.isEmpty()) return null;
        Pattern p = Pattern.compile(
            "<" + Pattern.quote(tagName) + ">([^<]*)</" + Pattern.quote(tagName) + ">",
            Pattern.CASE_INSENSITIVE
        );
        Matcher m = p.matcher(xml);
        if (m.find()) {
            String value = m.group(1);
            return value != null ? value.trim() : null;
        }
        return null;
    }

    @Nullable
    private static String pickIpv4(@Nullable String raw) {
        if (raw == null || raw.trim().isEmpty()) return null;
        String[] parts = raw.trim().split("[;,\\s]+");
        for (String part : parts) {
            String trimmed = part.trim();
            if (IPV4_PATTERN.matcher(trimmed).matches()) {
                return trimmed;
            }
        }
        return null;
    }

    @Nullable
    private static String firstNonEmpty(String... values) {
        for (String v : values) {
            if (v != null && !v.trim().isEmpty()) {
                return v.trim();
            }
        }
        return null;
    }

    private static String normalizeHost(String raw) {
        String cleaned = raw.trim().replaceFirst("(?i)^https?://", "").replaceAll("/+$", "");
        return cleaned.isEmpty() ? "192.168.8.1" : cleaned;
    }

    private static String readStreamUtf8(@Nullable InputStream stream) throws IOException {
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
}
