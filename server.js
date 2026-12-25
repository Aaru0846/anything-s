const express = require("express");
const http = require("http");
const WebSocket = require("ws");
const crypto = require("crypto");

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

app.use(express.static("public"));

const rooms = new Map();

wss.on("connection", (ws) => {
  ws.on("message", (raw) => {
    let data;

    try {
      data = JSON.parse(raw);
    } catch {
      return;
    }

    if (data.type === "create-room") {
      const room = crypto.randomBytes(3).toString("hex");
      rooms.set(room, { admin: ws, guest: null });

      ws.room = room;
      ws.role = "admin";

      ws.send(JSON.stringify({
        type: "room-created",
        room
      }));
    }

    if (data.type === "join-room") {
      const entry = rooms.get(data.room);

      if (!entry || entry.guest) {
        ws.send(JSON.stringify({ type: "error" }));
        return;
      }

      entry.guest = ws;
      ws.room = data.room;
      ws.role = "guest";

      entry.admin.send(JSON.stringify({ type: "guest-joined" }));
    }

    if (data.type === "offer" ||
        data.type === "answer" ||
        data.type === "candidate" ||
        data.type === "stop") {
      const entry = rooms.get(ws.room);
      if (!entry) return;

      const other = ws.role === "admin"
        ? entry.guest
        : entry.admin;

      if (other && other.readyState === WebSocket.OPEN) {
        other.send(JSON.stringify(data));
      }
    }
  });

  ws.on("close", () => {
    const entry = rooms.get(ws.room);
    if (!entry) return;

    const other = ws.role === "admin"
      ? entry.guest
      : entry.admin;

    if (other && other.readyState === WebSocket.OPEN) {
      other.send(JSON.stringify({ type: "stop" }));
    }

    rooms.delete(ws.room);
  });
});

app.get("/health", (req, res) => {
  res.send("Anything S server is running");
});

const PORT = process.env.PORT || 3000;

server.listen(PORT, "0.0.0.0", () => {
  console.log("Server running on port " + PORT);
});
