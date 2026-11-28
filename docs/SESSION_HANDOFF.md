# Session Handoff — Huawei Manager Pro v2.1.0

## Branch & Release State
- **Primary Branch:** `main` (merged from `feat/v2-rebuild`, synced with `origin/main` on `https://github.com/y1nn/huawei-manager-pc`)
- **Repository Visibility:** Public
- **Release Tag:** `v2.1.0` (with signed R8 Android Release APK attached)

## Project Overview
**Huawei Manager Pro v2.1.0** is a full-stack Web / Desktop PWA (React 19 + TypeScript + Vite 8 + Express 5) and Native Android (Capacitor 8) management suite engineered for Huawei 4G LTE-A / 5G HiLink routers (verified live on Optus Huawei B525s-65a Cat 6).

## Completed Architecture (v2.0 + v2.1.0)
1. **Unified Backend (`server.ts`, `server/proxyMiddleware.ts`, `server/tcpPingMiddleware.ts`, `vite.config.ts`)**
   - Shared anti-SSRF HiLink proxy (`isValidRouterHost`) with cookie isolation (`x-router-set-cookie`, `x-router-token`, `x-router-token-1`, `x-router-token-2`) and pure TCP SYN-ACK `/api-ping` timing across allowlisted EU/MENA/DNS hosts + dynamic router gateway.
2. **Core Protocol & Strict Live/Demo Isolation (`src/core/`)**
   - Pure-JS SHA-256 (`src/core/crypto/sha256.ts`), `AsyncMutex` serialized writes, `HiLinkRouterClient` with zero mock fallbacks, and opt-in isolated `DemoRouterClient`.
   - Verified B525s-65a Optus dual-band Wi-Fi fix: reads/updates real radio switches via `/api/wlan/status-switch-settings` + `/api/monitoring/status` (`<WifiStatus>`), resolves TR-069 `Radio.1.` (`2.4GHz`) vs `Radio.2.` (`5GHz`), and handles `<WifiBroadcast>` + `/api/wlan/multi-macfilter-settings`.
3. **v2.1 Feature Suite & Custom Branding**
   - **Pre-Game Quick Check** (`src/utils/preGameCheck.ts`, `src/components/PreGameCheckCard.tsx`).
   - **24-Hour IndexedDB Telemetry Store** (`src/core/storage/telemetryDb.ts`) with hourly analytics & CSV export (`SignalDetails.tsx`).
   - **Multi-Router Profiles** (`src/core/state/routerProfiles.ts`) with zero stored passwords (`SystemSettings.tsx`, `Layout.tsx`).
   - **Android Foreground Service** (`TowerGuardService.java`, `HuaweiNetPlugin.java`) for 24/7 lock-screen tower & IP monitoring.
   - **Desktop PWA & Branding** (`public/sw.js`, `public/manifest.json`, `docs/assets/banner.png`, `public/assets/icon*.png`, Android mipmap launcher icons).

## Verification
- **Unit Tests (`npm test`):** 8/8 files, 61/61 tests passed (including B525s-65a Optus dual-band Wi-Fi regression tests).
- **Linter (`npm run lint`):** 0 errors.
- **Web Build (`npm run build`):** 0 TypeScript errors (`tsc -b && vite build`).
- **Android Builds (`npx cap sync android` + `./gradlew.bat assembleDebug assembleRelease` on JDK 21):** Both Debug and R8-minified signed Release APKs built and verified (`apksigner` v2 verified).
- **Privacy & Commit Guard:** Verified zero local paths, zero secrets/keystores, and zero APK/build leftovers tracked in Git.

## Next Steps & Pitfalls
- **JDK 21 Required for Android:** Capacitor 8 requires `JavaVersion.VERSION_21` (`JAVA_HOME` must point to JDK 21).
- **Keep Release Keystore Local & Ignored:** Never commit `*.jks`, `*.keystore`, `android/keystore.properties`, or `*.apk` artifacts; keep a secure local backup of the release keystore for future APK updates.
- **Re-sync After Web Edits:** Run `npm run cap:sync` (`npm run build && npx cap sync android`) before assembling new Android APKs.
