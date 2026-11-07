# 📡 Huawei Manager Pro (Web & Android)

[![Platform](https://img.shields.io/badge/Platform-Web%20%7C%20Android%20Native%20(Capacitor%208)-blue.svg)](#)
[![React](https://img.shields.io/badge/React-19.2.8-61DAFB.svg?logo=react&logoColor=black)](#)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6.svg?logo=typescript&logoColor=white)](#)
[![Vite](https://img.shields.io/badge/Vite-8.2.2-646CFF.svg?logo=vite&logoColor=white)](#)
[![TailwindCSS](https://img.shields.io/badge/TailwindCSS-v4-06B6D4.svg?logo=tailwindcss&logoColor=white)](#)
[![License](https://img.shields.io/badge/License-MIT-green.svg)](#)

> **Next-Generation Cellular Router Management Suite for Huawei 4G LTE-A & 5G CPEs.**  
> Built to replace legacy Android WebView wrappers (such as *HuaweiManager v7/v8/HManager*) with a high-performance, responsive Web dashboard and a native Android application. Features hardware band locking, 3GPP RF telemetry, automated WAN IP hunting, cell tower watchdog, and competitive European gaming latency diagnostics.

---

## 📑 Table of Contents
1. [Overview & Key Innovations](#-overview--key-innovations)
2. [Architecture & Technology Stack](#-architecture--technology-stack)
3. [RF Engineering & 3GPP Formulations](#-rf-engineering--3gpp-formulations)
4. [Feature Breakdown](#-feature-breakdown)
5. [HiLink REST/XML API Reference](#-hilink-restxml-api-reference)
6. [Repository Structure](#-repository-structure)
7. [Getting Started & Local Development](#-getting-started--local-development)
8. [Android Native Build (APK)](#-android-native-build-apk)
9. [Developer Handover & Future Roadmap for Claude](#-developer-handover--future-roadmap-for-claude)

---

## 🚀 Overview & Key Innovations

Older Huawei router management tools rely on outdated Basic4Android (B4A) WebViews or Python 2 scripts with rigid layouts, lack of CORS handling, broken session management on modern firmwares, and misleading ping tests (relying on synthetic browser fetch loops with TLS handshakes).

**Huawei Manager Pro** solves these problems with modern software engineering:
* **True Native HTTP on Mobile**: Powered by `@capacitor/core` and `@capacitor/android` with `CapacitorHttp: { enabled: true }` and `android:usesCleartextTraffic="true"`, allowing zero-CORS direct REST communication with `192.168.8.1` directly from Android devices.
* **Smart WAN IP Subnet Hunter**: Automates cell modem reconnections to acquire targeted public/carrier subnets (e.g., `10.87.*`) that offer optimal peering and lowest ISP latency.
* **Tower Keeper & Cell Guard**: Real-time watchdog preventing unwanted intra-LTE cell handovers by monitoring eNodeB, Cell ID, and PCI values.
* **European Competitive Gaming Ping Engine**: Dedicated server-side TCP/HTTP ping probe testing genuine round-trip time (RTT) against European esports datacenters (Frankfurt, Paris, London, Amsterdam, Madrid) for CS2, Valorant, Apex Legends, Warzone, and EA FC.
* **3GPP TS 36.401 Signal Analytics**: Deconstructs raw E-UTRAN Cell Identifiers into exact eNodeB base station IDs, sector identities, and Physical Cell Identities (PCI PSS/SSS).

---

## 🏗 Architecture & Technology Stack

```mermaid
graph TD
    subgraph Client ["Client Layer"]
        WebUI["React 19 + TypeScript + Vite SPA<br/>(Tailwind CSS v4 + Recharts + Lucide)"]
        AndroidApp["Native Android App<br/>(Capacitor 8 Bridge + CapacitorHttp Plugin)"]
    end

    subgraph Middleware ["Middleware & Proxy Engine"]
        ViteDev["Vite Dev Server (Port 5173)<br/>Custom Proxy + /api-ping Middleware"]
        ExpressSrv["Express 5 Server (server.ts)<br/>Production LAN Server"]
        KeepAlive["Persistent HTTP/HTTPS Agent Pools<br/>(maxSockets: 50, keepAlive: 30s)"]
    end

    subgraph Hardware ["Target Hardware & WAN Network"]
        Router["Huawei HiLink CPE (192.168.8.1)<br/>REST XML/JSON Protocol"]
        Tower["eNodeB / gNodeB Cellular Tower<br/>(LTE-A / 5G NSA/SA Bands)"]
        GameServers["EU Gaming Clusters<br/>(Valve, Riot, EA, Blizzard)"]
    end

    WebUI -->|Localhost / LAN| ViteDev
    AndroidApp -->|Native Direct Cleartext HTTP| Router
    ViteDev -->|CSRF & Cookie Sanitization| Router
    ViteDev -->|Low-Level Socket RTT| GameServers
    Router <-->|3GPP RF Carrier Wave| Tower
```

### Core Technologies:
* **Frontend**: React 19, TypeScript, Tailwind CSS v4, Lucide React, Recharts (for real-time RF telemetry graphing).
* **Mobile Runtime**: Capacitor 8 Native Android Runtime with cleartext LAN routing.
* **Development & Build Engine**: Vite 8 with custom Node.js middleware for low-level TCP/HTTP network probing.
* **API Protocol Layer**: HiLink XML/JSON parser with automatic session token recycling, SHA256 / SCRAM authentication, and dual-mode routing.

---

## 🔬 RF Engineering & 3GPP Formulations

### 1. E-UTRAN Cell Identifier (ECI) Decomposition
In standard 3GPP TS 36.401 and TS 36.331 specifications, the 28-bit global Cell Identity is partitioned into an eNodeB ID (Macro base station) and a local Sector Cell ID:
$$\text{eNodeB ID} = \left\lfloor \frac{\text{Cell ID}}{256} \right\rfloor = \text{Cell ID} \gg 8$$
$$\text{Sector ID} = \text{Cell ID} \pmod{256} = \text{Cell ID} \ \& \ \text{0xFF}$$

*Implementation location:* `src/utils/signalCalc.ts`

### 2. Physical Cell Identity (PCI) Decomposition
The Physical Cell Identity (ranging from 0 to 503) defines the cell's physical layer sequence, decomposed into:
$$\text{PSS (Primary Synchronization Signal)} = \text{PCI} \pmod 3 \in \{0, 1, 2\}$$
$$\text{SSS (Secondary Synchronization Signal)} = \left\lfloor \frac{\text{PCI}}{3} \right\rfloor \in \{0, \dots, 167\}$$
$$\text{PCI} = 3 \times \text{SSS} + \text{PSS}$$

### 3. LTE Band Hex Bitmask Encoding
Huawei HiLink firmwares accept band configuration via a 64-bit hexadecimal bitmask submitted to `/api/net/net-mode`:
$$\text{Bitmask} = \sum_{i} 2^{(\text{Band } i - 1)}$$

| Band Number | Frequency | Hexadecimal Bitmask |
| :--- | :--- | :--- |
| **Band 1** | 2100 MHz FDD | `0x1` |
| **Band 3** | 1800 MHz FDD | `0x4` |
| **Band 7** | 2600 MHz FDD | `0x40` |
| **Band 8** | 900 MHz FDD | `0x80` |
| **Band 20** | 800 MHz FDD | `0x80000` |
| **Band 28** | 700 MHz FDD | `0x8000000` |
| **Band 38** | 2600 MHz TDD | `0x2000000000` |
| **Band 40** | 2300 MHz TDD | `0x8000000000` |
| **Band 41** | 2500 MHz TDD | `0x10000000000` |

*Carrier Aggregation example*: Locking to **B1 + B3 + B7 + B20** yields:
$$0x1 + 0x4 + 0x40 + 0x80000 = \mathbf{0x80045}$$

---

## ⚡ Feature Breakdown

### 🎯 1. WAN IP Subnet Hunter (`src/utils/ipHunterService.ts`)
* Many cellular ISPs assign dynamic IPs from differing subnets upon modem reconnect. Certain subnets route through high-latency routing nodes, while others route through low-hop fiber backbones.
* **IP Hunter** executes an automated loop:
  1. Inspects current WAN IP via `/api/monitoring/status`.
  2. Compares against user target pattern (e.g. `10.87.*` or `10.87.26.*`).
  3. If mismatched, toggles cellular data switch (`/api/dialup/mobile-dataswitch`) or performs quick network mode cycling.
  4. Delays with progressive backoff until the ideal IP block is acquired, logging all attempts and timing.

### 🛡 2. Tower Keeper (Cell Lock Watchdog)
* Prevents the router from roaming or dropping to a congested cell tower with degraded signal.
* Allows bookmarking the current active tower (`eNodeB`, `Cell ID`, `PCI`, `Band`).
* An active background watchdog verifies current cell parameters every few seconds. If an unauthorized cell handover occurs, the app raises an alert or executes a reconnect sequence to restore the preferred cell connection.

### 🎮 3. European Gaming Latency Probe (`src/utils/pingDiagnostics.ts`)
* Unlike standard browser pings that suffer from local TLS handshakes and CORS overhead, our engine routes probes through a dedicated Vite/Express server middleware `/api-ping`.
* Uses persistent socket keep-alive connections with TCP warm-up to measure true physical round-trip times.
* Preconfigured European competitive clusters:
  * 🇩🇪 **Frankfurt (EU Central)**: Valve CS2, Riot EU Central, AWS eu-central-1
  * 🇫🇷 **Paris (EU West 2)**: Ubisoft, EA France, GCP europe-west9
  * 🇬🇧 **London (EU West 1)**: Faceit UK, Valve UK, Cloudflare LHR
  * 🇳🇱 **Amsterdam (EU North)**: Blizzard EU, Riot Amsterdam, AMS-IX
  * 🇪🇸 **Madrid (EU South)**: Riot EU South, AWS eu-south-2

### 📡 4. RF Signal Telemetry & Antenna Alignment
* Real-time metrics: **RSRP** (dBm), **RSRQ** (dB), **SINR** (dB), **RSSI** (dBm).
* Interactive live signal gauge with visual color-coded thresholds.
* Direct deep-link to **CellMapper** populated with current MNC, MCC, eNodeB, and Cell ID for physical mast location.

### 🔒 5. Wi-Fi Security, SMS & USSD
* **Connected Devices**: Live DHCP client table with MAC vendor lookup (OUI database) to identify hardware brands (Apple, Samsung, Intel, etc.).
* **SMS Inbox & Outbox**: Read, send, and delete cellular SMS messages with GSM7/UCS2 character encoding.
* **USSD Dialer**: Interactive balance checks, bundle activation, and SIM recharge codes with XML envelope formatting.

---

## 📡 HiLink REST/XML API Reference

The router's internal web server communicates via XML and JSON endpoints under `/api/*`. Huawei Manager Pro interfaces with the following key endpoints:

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/api/device/signal` | GET | Comprehensive RF parameters (RSRP, RSRQ, SINR, RSSI, Cell ID, PCI). |
| `/api/device/information` | GET | Device hardware, serial number, IMEI, IMSI, and firmware version. |
| `/api/monitoring/status` | GET | Network registration status, battery level, signal bars, and roaming. |
| `/api/monitoring/traffic-statistics` | GET | Real-time upload/download bitrates and session byte counters. |
| `/api/net/net-mode` | GET/POST | Read or enforce 4G/5G Network Mode and Band selection bitmasks. |
| `/api/net/current-plmn` | GET | Current registered carrier network name, MCC, and MNC. |
| `/api/dialup/mobile-dataswitch` | GET/POST | Toggles mobile cellular data connection on/off. |
| `/api/dialup/profiles` | GET | APN list and active connection profiles. |
| `/api/wlan/host-list` | GET | Connected Wi-Fi client devices, MAC addresses, and hostnames. |
| `/api/sms/sms-list` | POST | Paginated SMS inbox messages. |
| `/api/sms/send-sms` | POST | Composes and transmits outgoing SMS text messages. |
| `/api/ussd/get` / `/api/ussd/send` | POST | Initiates USSD sessions and receives network USSD responses. |
| `/api/device/control` | POST | Issues hardware reboot (`<Control><Control>1</Control></Control>`). |
| `/api/user/login` | POST | Authenticates session via challenge-response password hashing. |

---

## 📁 Repository Structure

```
huawei-manager-pc/
├── android/                         # Capacitor Native Android Project
│   ├── app/
│   │   ├── build.gradle            # Android application build configuration
│   │   └── src/main/
│   │       ├── AndroidManifest.xml # Cleartext traffic & network permissions
│   │       └── java/.../           # MainActivity.java Capacitor bridge
│   ├── build.gradle                # Root Gradle configuration
│   ├── gradle.properties           # JDK 21 and JVM memory tuning
│   └── local.properties            # Android SDK path definition
├── src/
│   ├── api/
│   │   ├── huaweiApi.ts            # HiLink API client (XML/JSON & Session Handler)
│   │   ├── mockData.ts             # Offline mock data for UI testing
│   │   └── types.ts                # TypeScript interfaces for all HiLink data
│   ├── components/
│   │   ├── CircularGauge.tsx       # Radial visual gauge for RF telemetry
│   │   ├── IpHunterModal.tsx       # IP Subnet Hunter & Tower Keeper UI
│   │   ├── Layout.tsx              # Main navigation & header layout
│   │   ├── NotificationBanner.tsx  # Toast alerts & notification banners
│   │   └── SignalGauge.tsx         # Color-coded signal strength component
│   ├── context/
│   │   └── AppContext.tsx          # Global reactive state for router credentials & status
│   ├── pages/
│   │   ├── AntennaAlignment.tsx    # 3GPP Cell ID, PCI PSS/SSS, CellMapper integration
│   │   ├── Automation.tsx          # Scheduled reboots and watchdog automation
│   │   ├── BandLocking.tsx         # LTE-A / 5G Band lock selection & CA calculation
│   │   ├── Dashboard.tsx           # Primary dashboard with live gauges & bitrates
│   │   ├── Diagnostics.tsx         # European gaming latency engine & ping charts
│   │   ├── SignalDetails.tsx       # Tabular RF metrics and historical trends
│   │   ├── SmsManager.tsx          # SMS inbox, compose, and delete operations
│   │   ├── SystemSettings.tsx      # Router reboot, reset, and Wi-Fi configurations
│   │   ├── UssdDialer.tsx          # SIM USSD command dialer
│   │   └── WifiSecurity.tsx        # Connected clients & MAC vendor inspection
│   ├── utils/
│   │   ├── automationService.ts    # Background rule runner for reboots & triggers
│   │   ├── bandInfo.ts             # 4G/5G band metadata and bitmask encoders
│   │   ├── dataFormat.ts           # Bitrate, byte formatting, and timestamp utils
│   │   ├── ipHunterService.ts      # Automated WAN IP hunting & Tower Guard watchdog
│   │   ├── macVendors.ts           # IEEE OUI MAC vendor database
│   │   ├── pingDiagnostics.ts      # Low-latency ping engine & target list
│   │   └── signalCalc.ts           # 3GPP TS 36.401 Cell ID/PCI decomposition logic
│   ├── App.tsx                     # React Router view registration
│   ├── main.tsx                    # React application bootstrap
│   └── index.css                   # Tailwind CSS v4 directives
├── capacitor.config.ts             # Capacitor 8 bridge configuration
├── package.json                    # Dependencies & NPM scripts
├── server.ts                       # Standalone Express LAN proxy server
├── vite.config.ts                  # Vite config with TCP ping probe middleware
└── Start-HuaweiManager.bat         # One-click Windows launch script
```

---

## 💻 Getting Started & Local Development

### Prerequisites:
* **Node.js**: `v20.x` or later.
* **Package Manager**: `npm` (bundled with Node.js).
* **Router Access**: Connected via Wi-Fi or Ethernet to a Huawei HiLink router (default IP: `192.168.8.1`).

### 1. Installation
Clone the repository and install dependencies:
```bash
git clone https://github.com/y1nn/huawei-manager-pc.git
cd huawei-manager-pc/huawei-manager-pc
npm install
```

### 2. Run Development Server
Start the development server with the integrated API proxy:
```bash
npm run dev
```
The application will launch at `http://localhost:5173/` and broadcast on your local network (e.g. `http://192.168.1.169:5173/`).

### 3. Production Build
```bash
npm run build
```
Production assets are output to `dist/`.

---

## 📱 Android Native Build (APK)

The project includes a ready-to-compile **Capacitor 8 Android project** in `android/`.

### Requirements:
* **JDK**: Microsoft OpenJDK 21 or Zulu JDK 21 (Capacitor 8 requires `JavaVersion.VERSION_21`).
* **Android SDK**: Build-Tools `34.0.0` or `35.0.0`, Platforms `android-34` / `android-36`.

### Build Commands:
```bash
# 1. Compile web assets
npm run build

# 2. Sync web assets into Android project
npx cap sync android

# 3. Assemble Debug APK via Gradle
cd android
./gradlew assembleDebug
```
The compiled APK will be located at:
`android/app/build/outputs/apk/debug/app-debug.apk`

---

## 🤖 Developer Handover & Future Roadmap for Claude

*Welcome Claude! This section outlines the codebase design decisions and concrete next steps for continuing development.*

### Architectural Conventions to Maintain:
1. **Zero-CORS on Android**: All router requests pass through `huaweiApi.ts`. When running inside Capacitor (`Capacitor.isNativePlatform()`), requests use `CapacitorHttp` which executes native OkHttp calls in Java, bypassing browser CORS restrictions completely. Keep this abstraction intact.
2. **Session Security & CSRF**: Modern Huawei firmwares cycle the `__RequestVerificationToken` on every mutating request. In `vite.config.ts` and `huaweiApi.ts`, ensure tokens extracted from `<response>` headers or XML payloads are forwarded to subsequent POST calls.
3. **Pure 3GPP Math**: When calculating eNodeB and Sector ID, always adhere to 3GPP TS 36.401 (`Math.floor(cellId / 256)`). Never slice raw decimal strings.

### Recommended Roadmap Items for Claude:
- [ ] **Android Background Service for Tower Keeper**:
  * Currently, the Tower Keeper watchdog runs in the WebView JavaScript runtime.
  * *Next Step*: Implement an Android Native Foreground Service (`Service` with persistent notification) to keep the watchdog running even when the screen is locked.
- [ ] **Historical Signal Telemetry Storage**:
  * Implement an IndexedDB store (using Dexie or localforage) to persist RSRP/SINR values over 24-hour periods, enabling RF degradation analysis.
- [ ] **5G NR-ARFCN & Dual Connectivity (EN-DC) Telemetry**:
  * Extend `bandInfo.ts` with 5G NR frequency calculations to map 5G NSA secondary cell parameters (e.g., n78, n41, n28).
- [ ] **Multi-Router Profile Switcher**:
  * Add a profile management screen in `SystemSettings.tsx` to save IP addresses and login credentials for multiple routers on the same network.
