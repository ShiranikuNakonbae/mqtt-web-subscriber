const http = require("http");
const fs = require("fs");
const path = require("path");
const { WebSocketServer } = require("ws");
const mqtt = require("mqtt");

// ─── Config ─────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
const STATIC_DIR = __dirname;

// ─── MIME types ─────────────────────────────────────────────────────────────
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

// ─── Static file server ─────────────────────────────────────────────────────
const server = http.createServer((req, res) => {
  let filePath = path.join(
    STATIC_DIR,
    req.url === "/" ? "index.html" : req.url,
  );

  // Security: prevent directory traversal
  if (!filePath.startsWith(STATIC_DIR)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { "Content-Type": "text/plain" });
      res.end("Not Found");
      return;
    }
    const ext = path.extname(filePath);
    res.writeHead(200, {
      "Content-Type": MIME[ext] || "application/octet-stream",
    });
    res.end(data);
  });
});

// ─── WebSocket server ───────────────────────────────────────────────────────
const wss = new WebSocketServer({ server });

wss.on("connection", (ws) => {
  console.log(`[ws] Browser connected (total: ${wss.clients.size})`);

  let mqttClient = null;
  let subscribedTopics = [];

  function send(type, data = {}) {
    if (ws.readyState === ws.OPEN) {
      ws.send(JSON.stringify({ type, ...data }));
    }
  }

  ws.on("message", (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }

    switch (msg.type) {
      // ── Connect to MQTT broker ──────────────────────────────────────────
      case "connect": {
        const brokerUrl = msg.url || "mqtt://localhost:1883";
        const opts = {
          clean: true,
          connectTimeout: 5000,
          reconnectPeriod: 0, // no auto-reconnect — browser controls it
          keepalive: 60,
          protocolVersion: 4,
          clientId:
            msg.clientId || `relay_${Math.random().toString(16).slice(2, 10)}`,
        };
        if (msg.username) opts.username = msg.username;
        if (msg.password) opts.password = msg.password;

        console.log(`[mqtt] Connecting to ${brokerUrl}...`);

        try {
          mqttClient = mqtt.connect(brokerUrl, opts);
        } catch (e) {
          send("error", {
            message: `Failed to create MQTT client: ${e.message}`,
          });
          return;
        }

        mqttClient.on("connect", () => {
          console.log("[mqtt] Connected");
          send("status", { status: "connected" });

          const topic = msg.topic || "#";
          mqttClient.subscribe(topic, { qos: 1 }, (err) => {
            if (err) {
              send("error", { message: `Subscribe failed: ${err.message}` });
            } else {
              subscribedTopics = [topic];
              send("subscribed", { topic });
              console.log(`[mqtt] Subscribed to: ${topic}`);
            }
          });
        });

        mqttClient.on("message", (topic, payload) => {
          send("message", { topic, payload: payload.toString() });
        });

        mqttClient.on("error", (err) => {
          send("error", { message: err.message });
        });

        mqttClient.on("close", () => {
          send("status", { status: "disconnected" });
        });

        mqttClient.on("reconnect", () => {
          send("status", { status: "connecting" });
        });

        mqttClient.on("offline", () => {
          send("status", { status: "offline" });
        });

        break;
      }

      // ── Subscribe to additional topic ────────────────────────────────────
      case "subscribe": {
        if (!mqttClient) {
          send("error", { message: "Not connected to broker" });
          return;
        }
        const topic = msg.topic;
        mqttClient.subscribe(topic, { qos: 1 }, (err) => {
          if (err) {
            send("error", { message: `Subscribe failed: ${err.message}` });
          } else {
            subscribedTopics.push(topic);
            send("subscribed", { topic });
          }
        });
        break;
      }

      // ── Disconnect from MQTT broker ─────────────────────────────────────
      case "disconnect": {
        if (mqttClient) {
          mqttClient.end(true, () => {
            console.log("[mqtt] Disconnected");
            send("status", { status: "disconnected" });
            mqttClient = null;
            subscribedTopics = [];
          });
        }
        break;
      }

      default:
        send("error", { message: `Unknown command: ${msg.type}` });
    }
  });

  ws.on("close", () => {
    console.log(`[ws] Browser disconnected (total: ${wss.clients.size})`);
    if (mqttClient) {
      mqttClient.end(true);
      mqttClient = null;
    }
  });

  ws.on("error", (err) => {
    console.error(`[ws] Error: ${err.message}`);
  });
});

// ─── Start ──────────────────────────────────────────────────────────────────
server.listen(PORT, () => {
  console.log("");
  console.log("  ╔══════════════════════════════════════════╗");
  console.log("  ║   MQTT Telemetry Dashboard Server       ║");
  console.log("  ╠══════════════════════════════════════════╣");
  console.log(`  ║  HTTP:   http://localhost:${PORT}          ║`);
  console.log(`  ║  WS:     ws://localhost:${PORT}            ║`);
  console.log("  ╚══════════════════════════════════════════╝");
  console.log("");
});
