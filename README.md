<p align="center">
  <img src="docs/assets/banner.png" alt="Huawei Manager Pro v2.1 Banner" width="100%" />
</p>

# 📡 Huawei Manager Pro v2.1 (Web, Desktop PWA & Native Android)

[![Version](https://img.shields.io/badge/Version-2.1.0-06b6d4.svg)](#)
[![Platform](https://img.shields.io/badge/Platform-Web%20PWA%20%7C%20Android%20Native%20(Capacitor%208)-blue.svg)](#)
[![React](https://img.shields.io/badge/React-19-61DAFB.svg?logo=react&logoColor=black)](#)
[![TypeScript](https://img.shields.io/badge/TypeScript-5%2F6-3178C6.svg?logo=typescript&logoColor=white)](#)
[![Vite](https://img.shields.io/badge/Vite-8.2.2-646CFF.svg?logo=vite&logoColor=white)](#)
[![TailwindCSS](https://img.shields.io/badge/TailwindCSS-v4-06B6D4.svg?logo=tailwindcss&logoColor=white)](#)
[![License](https://img.shields.io/badge/License-MIT-green.svg)](#)

> **Next-Generation Cellular Router Management Suite for Huawei 4G LTE-A & 5G HiLink CPEs.**  
> Completely rebuilt in **v2.1** with an isolated Live/Demo client architecture, a unified anti-SSRF proxy & pure TCP SYN-ACK ping backend, native Android HTTP/TCP & 24/7 Foreground Tower/IP Guard (`HuaweiNetPlugin` + `TowerGuardService`), Pre-Game Quick Check, 24-hour IndexedDB RF telemetry history, Multi-Router Profiles, and an R8-shrunk signed Android Release APK (~1.3 MB).

---

## 📲 Download Native Android APK (v2.1.0)

Ready-to-install **Signed R8 Release APK** (optimized & shrunk by ~90% compared to legacy builds):

👉 **[Download Latest APK from GitHub Releases](https://github.com/y1nn/huawei-manager-pc/releases/latest)**

* **Package ID:** `com.huaweimanager.pro`
* **Version:** `2.1.0` (`versionCode 2`)
* **Built with:** Capacitor 8 + JDK 21 + R8 (`minifyEnabled true`, `shrinkResources true`)
* **Native Features:** Direct LAN HTTP with strict timeouts (`HuaweiNetPlugin.java`), native TCP SYN-ACK ping (`Socket.connect`), Android 13–16 Foreground Service (`TowerGuardService.java`), and native CSV sharing via `FileProvider`.

---

## 📑 Table of Contents
1. [Key Features in v2.1](#-key-features-in-v21)
2. [Architecture & Technology Stack](#-architecture--technology-stack)
3. [RF Engineering & 3GPP Formulations](#-rf-engineering--3gpp-formulations)
4. [Repository Structure](#-repository-structure)
5. [Getting Started (PC / LAN / Desktop PWA)](#-getting-started-pc--lan--desktop-pwa)
6. [Building Android Native APKs](#-building-android-native-apks)
7. [Automated Tests & Verification](#-automated-tests--verification)

---

## 🚀 Key Features in v2.1

* **🎮 Pre-Game Quick Check (`src/utils/preGameCheck.ts`)**:
  * One-click check from the Dashboard verifying **WAN IP subnet match** (e.g. `10.87.*`), **preferred cell tower lock** (`eNodeB` + `PCI`), **RF quality** (`SINR`/`RSRP`), and **3 live TCP SYN-ACK probes to AWS Frankfurt** (`dynamodb.eu-central-1.amazonaws.com:443`).
* **🎯 WAN IP Subnet Hunter & Alert-Only Tower Monitor (`src/utils/ipHunterService.ts`)**:
  * Deterministic, cancellable state-machine (`AbortController`) using clean `/api/dialup/mobile-dataswitch` cycling with `finally` data-restore safety and strict octet/CIDR subnet matching.
  * Honest **Tower Handover Monitor** with 3-poll hysteresis and alert logs (no destructive random reconnects).
* **🛡️ Native Android 24/7 Foreground Service (`TowerGuardService.java`)**:
  * Keeps monitoring cell tower (`eNodeB` / `PCI`) and WAN IP subnet drift even when the phone screen is locked or gaming in the foreground, with a silent ongoing status notification (plus one-tap Stop action) and high-priority drift/disconnect alerts.
* **📶 Full Optus / Dual-Band B525s-65a Wi-Fi Control (`HiLinkRouterClient.ts`)**:
  * Accurately reads master radio power states from `/api/wlan/status-switch-settings` & `/api/monitoring/status` (`<WifiStatus>`), resolves TR-069 `Radio.1.` (`2.4GHz`) vs `Radio.2.` (`5GHz`) SSIDs cleanly, and supports read-modify-write updates without overwriting unsaved user form edits.
* **📊 24-Hour Historical Telemetry (`src/core/storage/telemetryDb.ts`)**:
  * Zero-dependency IndexedDB ring store recording Live authenticated `RSRP`, `RSRQ`, `SINR`, band, tower IDs, WAN IP, and periodic EU Frankfurt latency for 24 hours, with `1h/6h/24h` trend charts, hourly peak/off-peak analytics, and UTF-8 CSV export.
* **⚡ Pure TCP SYN-ACK Gaming Ping & Honest Speed Diagnostics (`server/tcpPingMiddleware.ts`, `src/utils/pingDiagnostics.ts`)**:
  * Real socket connect RTT on both Web (`/api-ping`) and Android (`HuaweiNet.tcpPing`) against allowlisted EU cloud/gaming regions (Frankfurt, Paris, London, Amsterdam, Madrid, Stockholm, Ireland), MENA/DNS (`1.1.1.1`, `8.8.8.8`, `9.9.9.9`), and dynamic Router Gateway (`:80`). Zero artificial latency floors and zero fabricated fallback speeds.
* **🔀 Multi-Router Profiles & Isolated Demo Mode**:
  * Switch cleanly between multiple saved router IPs (`192.168.7.1`, `192.168.8.1`, etc.) with **zero stored passwords**.
  * Opt-in isolated **Demo Mode** (`DemoRouterClient`) completely separated from `HiLinkRouterClient` (zero mock data fallback in Live mode).
* **🖥️ Installable Desktop PWA**:
  * App-shell Service Worker (`public/sw.js` — strictly bypasses `/api/*`, `/api-ping`, and `/health`) with one-click Windows/Edge/Chrome install prompt.

---

## 🏗 Architecture & Technology Stack

```mermaid
graph TD
    subgraph UI["Client Layer (React 19 + TypeScript + Tailwind v4)"]
        Pages["10 Responsive RTL Pages + Mobile Bottom Nav + Fixed Toast Portal"]
        Stores["Split Stores (connectionStore + telemetryStore + routerProfilesStore)"]
        Poller["Central Visibility-Aware Polling Coordinator"]
    end

    subgraph Core["Protocol & Domain Layer (Zero Mock Bleed)"]
        Client["IRouterClient"]
        Live["HiLinkRouterClient (Async Write Mutex + Pure-JS SHA-256 + Strict XML)"]
        Demo["DemoRouterClient (Isolated Opt-In Simulation)"]
        Services["3GPP RF Math | Pre-Game Check | IP Hunter FSM | IndexedDB 24h | Diagnostics"]
    end

    subgraph Transport["Platform Transport Layer"]
        WebProxy["Unified Express 5 / Vite Backend (server/proxyMiddleware.ts + server/tcpPingMiddleware.ts)"]
        AndroidPlugin["Native Android Bridge (HuaweiNetPlugin.java + TowerGuardService.java)"]
    end

    Pages --> Stores
    Stores --> Poller
    Poller --> Client
    Services --> Client
    Client --> Live
    Client --> Demo
    Live -->|Web / LAN / PWA| WebProxy
    Live -->|Android APK| AndroidPlugin
```

### Core Protocol Safeguards:
1. **Pure-JS SHA-256 Auth (`src/core/crypto/sha256.ts`)**: Works identically on `localhost`, plain LAN HTTP (`http://192.168.x.x`), and Android WebView without relying on `crypto.subtle`.
2. **Serialized CSRF Token Rotation**: Single-flight `AsyncMutex` for POST/auth mutations reading `__RequestVerificationToken`, `one`, and `two` headers, with strict cookie isolation (`x-router-set-cookie`).
3. **Pure 3GPP TS 36.401 Math**: Base-10 `cell_id` parsing (`eNodeB = Math.floor(cellId / 256)`, `Sector = cellId % 256`), accurate `CurrentNetworkTypeEx` decoding (`101 = 4G`, `1011 = 4G+ CA`, `44 = 3G HSPA`, `111 = 5G NR`), and Cat 6 `64QAM`/`256QAM` MCS analysis.

---

## 🔬 RF Engineering & 3GPP Formulations

- **ECI Decomposition:**
  $$\text{eNodeB ID} = \left\lfloor \frac{\text{Cell ID}}{256} \right\rfloor, \quad \text{Sector ID} = \text{Cell ID} \pmod{256}$$
- **PCI Decomposition:**
  $$\text{PSS} = \text{PCI} \pmod 3 \in \{0,1,2\}, \quad \text{SSS} = \left\lfloor \frac{\text{PCI}}{3} \right\rfloor \in \{0,\dots,167\}$$
- **LTE Band 64-bit Hex Bitmask (`/api/net/net-mode`):**
  $$\text{Bitmask} = \sum_{i} 2^{(\text{Band } i - 1)}$$
  *(Example: `B3 + B28` = `0x4 + 0x8000000` = `0x8000004`)*

---

## 📁 Repository Structure

```text
huawei-manager-pc/
├── android/                                 # Capacitor 8 Native Android Project
│   └── app/src/main/java/com/huaweimanager/pro/
│       ├── HuaweiNetPlugin.java             # Native HTTP, TCP Ping, CSV Share & Guard Bridge
│       ├── TowerGuardService.java           # 24/7 Foreground Tower & WAN IP Monitor Service
│       └── MainActivity.java                # Capacitor Bridge Registration
├── docs/
│   ├── assets/banner.png                    # README Hero Banner
│   └── SESSION_HANDOFF.md                   # Engineering Handover Log
├── public/
│   ├── assets/                              # App & PWA Icons (192x192, 256x256, 512x512)
│   ├── manifest.json                        # Desktop PWA Manifest
│   └── sw.js                                # Static-only App Shell Service Worker
├── server/
│   ├── proxyMiddleware.ts                   # Anti-SSRF HiLink Proxy & Cookie Isolator
│   └── tcpPingMiddleware.ts                 # Allowlisted TCP SYN-ACK Ping Engine
├── src/
│   ├── api/                                 # Types, Isolated Demo Data & API Barrel
│   ├── components/                          # Layout, AuthGate, ToastPortal, PreGameCheckCard, Gauges
│   ├── core/
│   │   ├── __tests__/                       # Vitest Unit Test Suites (61 tests)
│   │   ├── api/                             # IRouterClient, HiLinkRouterClient, DemoRouterClient
│   │   ├── crypto/                          # Pure-JS SHA-256 & HiLink Password Hashing
│   │   ├── state/                           # Split Reactive Stores, Router Profiles & Poller
│   │   ├── storage/                         # 24h IndexedDB Telemetry Store
│   │   └── transport/                       # Web Proxy & Native Android Transports
│   ├── pages/                               # 10 Responsive Arabic RTL Pages
│   └── utils/                               # 3GPP RF Math, IP Hunter FSM, Pre-Game Check, Diagnostics
├── capacitor.config.ts
├── package.json
├── server.ts                                # Unified Express 5 Production + LAN Server
├── Start-HuaweiManager.bat                  # One-Click Windows Launcher
├── vite.config.ts
└── vitest.config.ts
```

---

## 💻 Getting Started (PC / LAN / Desktop PWA)

### Prerequisites
- **Node.js** `v20.x` or later (`npm` bundled)
- Connected to a Huawei HiLink router (e.g., `192.168.8.1` or `192.168.7.1`)

### Installation & Run
```bash
git clone https://github.com/y1nn/huawei-manager-pc.git
cd huawei-manager-pc
npm install

# Production server (serves built dist/ + /api proxy + /api-ping on port 3001)
npm run prod

# Or Vite development server (port 5173 with integrated proxy/ping middleware)
npm run dev
```

On Windows, double-clicking `Start-HuaweiManager.bat` automatically checks Node.js, builds `dist/` if needed, starts the server on port `3001`, and opens the app in your browser (where you can install it as a standalone Windows Desktop PWA via Chrome/Edge).

---

## 📱 Building Android Native APKs

### Requirements
- **JDK 21** (Capacitor 8 requires `JavaVersion.VERSION_21`)
- **Android SDK** (`compileSdk` / `targetSdk` 36)

### Commands
```bash
# Build web assets & sync into Android project
npm run cap:sync

# Build Debug APK
cd android && ./gradlew assembleDebug

# Build R8-shrunk Release APK (configure android/keystore.properties or RELEASE_* env vars for signing)
cd android && ./gradlew assembleRelease
```

---

## 🧪 Automated Tests & Verification

```bash
npm test      # Runs all 8 Vitest suites (61 tests)
npm run lint  # Runs oxlint static analysis
npm run build # TypeScript strict check + Vite production bundle
```
