# MQTT Telemetry Dashboard

A lightweight, zero-build web dashboard for monitoring IoT device telemetry over MQTT. Displays live temperature, humidity, battery, RSSI, and proximity data from ESP32 devices — with per-device cards that auto-discover from topic patterns.

![Stack: Vanilla JS + Node.js](https://img.shields.io/badge/stack-Vanilla%20JS%20%2B%20Node.js-brightgreen)
![Dependencies: 2](https://img.shields.io/badge/dependencies-2-blue)

---

## Architecture

```
┌──────────────┐     WebSocket      ┌──────────────┐     MQTT / TCP     ┌──────────────────┐
│   Browser    │ ◄──────────────► │  Relay Server │ ◄──────────────► │  MQTT Broker     │
│  (index.html)│    ws://loc...    │  (server.js)  │  mqtt://bro...   │  e.g. Mosquitto  │
└──────────────┘                   └──────────────┘                   └──────────────────┘
```

The dashboard supports **two connection modes**, toggleable in the UI:

| Mode | Path | Requires |
|------|------|----------|
| **🔄 Relay** (default) | Browser → Node.js server → MQTT broker | Node.js server running |
| **⚡ Direct** | Browser → MQTT broker (mqtt.js) | WebSocket-enabled broker |

### Why relay mode?

Browsers can only speak **WebSocket** (`ws://` / `wss://`). Most MQTT brokers (Mosquitto, EMQX, etc.) use raw TCP on port 1883. The relay server bridges this gap — it connects to your TCP MQTT broker and forwards messages to the browser over WebSocket.

---

## Features

- **Live device cards** — one card per MAC address, auto-discovered from topic or JSON payload
- **Dynamic tiles** — each metric (temperature, humidity, battery, RSSI, proximity) only appears if the device actually sends it; missing fields hide automatically
- **Steady rendering** — targeted DOM updates; no flicker, no full re-render on every message
- **Configurable connection** — broker URL, port, username, password, topic pattern, and client ID — all editable in the web UI
- **Connect / Disconnect** — with live status badge (Connected · Connecting · Offline · Error)
- **Color-coded metrics** — red for high temp / low battery / weak RSSI; green for healthy values
- **Event log** — timestamped connection and message events
- **Stats counter** — device count and total messages received

---

## Project Structure

```
mqtt-subscriber-web/
├── index.html          # Frontend — single-file SPA (Tailwind CSS + mqtt.js via CDN)
├── server.js           # Relay server — HTTP static files + WebSocket + MQTT client
├── package.json        # 2 dependencies: mqtt, ws
└── package-lock.json
```

| File | Size | Role |
|------|------|------|
| `index.html` | ~25 KB | Browser UI, dual-mode MQTT client, targeted DOM rendering |
| `server.js` | ~4 KB | Serves static files, WebSocket relay, MQTT/TCP bridge |

---

## Quick Start

### 1. Install

```bash
cd mqtt-subscriber-web
npm install
```

### 2. Start the relay server

```bash
npm start
```

```
  ╔══════════════════════════════════════════╗
  ║   MQTT Telemetry Dashboard Server       ║
  ╠══════════════════════════════════════════╣
  ║  HTTP:   http://localhost:3000          ║
  ║  WS:     ws://localhost:3000            ║
  ╚══════════════════════════════════════════╝
```

### 3. Open the dashboard

Navigate to **http://localhost:3000** in your browser.

### 4. Configure & connect

The dashboard starts in **Relay mode** with these defaults:

| Setting | Default |
|---------|---------|
| Relay Server URL | `ws://localhost:3000` |
| Broker URL | `mqtt://192.168.68.106:1885` |
| Topic Pattern | `/iot/esp32/+/telemetry` |

Edit any field, then click **Connect**.

---

## Expected MQTT Payload

The dashboard expects JSON messages like:

```json
{
  "ts": "2026-06-22T15:57:57.000Z",
  "data": {
    "mac": "C300006C5E3F",
    "rssi": -85,
    "battery": 100,
    "temperature": 23.83,
    "humidity": 76.26,
    "proximity": "far"
  }
}
```

- **`data.mac`** — used as the device identifier (falls back to extracting it from the topic)
- **`data.temperature`** — °C, red if > 30
- **`data.humidity`** — %
- **`data.battery`** — %, red if ≤ 30, yellow if ≤ 60
- **`data.rssi`** — dBm, red if < -80, yellow if < -60
- **`data.proximity`** — `near` / `mid` / `far`
- **`ts`** — ISO timestamp (falls back to current time)

Any field can be omitted — the corresponding tile simply won't appear on the card.

---

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | HTTP + WebSocket server port |

```bash
PORT=8080 npm start
```

---

## Direct Mode (no server needed)

If your MQTT broker supports **WebSocket** natively (e.g. Mosquitto with `listener 9001` + `protocol websockets`), you can skip the Node.js server entirely:

1. Toggle to **⚡ Direct MQTT** in the UI
2. Enter the WebSocket broker URL, e.g. `ws://192.168.68.106:9001`
3. Click **Connect**

To open the dashboard without the relay server:

```bash
open index.html
```

> **Note:** In direct mode, `mqtt.js` runs entirely in the browser. No build step or server required.

---

## Enabling WebSocket on Mosquitto

Add this to `mosquitto.conf`:

```
listener 1883
protocol mqtt

listener 9001
protocol websockets
```

Then restart Mosquitto. The dashboard can now use direct mode with `ws://your-broker:9001`.

---

## Tech Stack

| Layer | Choice | Why |
|-------|--------|-----|
| Frontend | Vanilla JS | No framework overhead |
| Styling | Tailwind CSS CDN | Utility-first, no build |
| MQTT (browser) | mqtt.js v5 CDN | Standard browser MQTT client |
| Server | Node.js built-in `http` | Zero extra HTTP deps |
| WebSocket | `ws` (8.x) | Lightweight WS server |
| MQTT (server) | `mqtt` (5.x) | TCP MQTT client for Node |
| **Total deps** | **2** | |

---

## License

MIT
