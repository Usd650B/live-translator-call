// The "phone exchange" for our video call.
//
// Video and sound do NOT go through this server. It only introduces two browsers
// to each other (this is called "signalling"): it passes little notes between them
// until they can talk directly, peer to peer, with WebRTC.

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { WebSocketServer } from "ws";

const PORT = Number(process.env.PORT) || 3000;
const page = new URL("./public/index.html", import.meta.url);

// Helpers that let two browsers find a path to each other through home routers.
// STUN is free and enough for most networks. Very strict networks (some offices,
// schools, mobile data) also need a TURN relay: put its details in .env.
function iceServers() {
  const servers = [{ urls: (process.env.STUN_URLS || "stun:stun.l.google.com:19302").split(",") }];
  if (process.env.TURN_URLS) {
    servers.push({
      urls: process.env.TURN_URLS.split(","),
      username: process.env.TURN_USERNAME,
      credential: process.env.TURN_CREDENTIAL,
    });
  }
  return servers;
}

// ---- the web page ----
const server = createServer(async (req, res) => {
  const path = new URL(req.url, "http://x").pathname;
  if (req.method === "GET" && (path === "/" || path === "/index.html")) {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    return res.end(await readFile(page, "utf8"));
  }
  if (req.method === "GET" && path === "/api/config") {
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ iceServers: iceServers() }));
  }
  res.writeHead(404, { "Content-Type": "text/plain" });
  res.end("Not found");
});

// ---- the phone exchange ----
const rooms = new Map(); // room code -> Set of people in it (at most 2)
let nextId = 1;
const wss = new WebSocketServer({ server, path: "/ws", maxPayload: 64 * 1024 });

function send(ws, msg) {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
}
function otherPerson(ws) {
  for (const p of rooms.get(ws.room) ?? []) if (p !== ws) return p;
}
function leave(ws) {
  const people = rooms.get(ws.room);
  if (!people?.delete(ws)) return;
  const [other] = people; // whoever is still in the room
  if (other) send(other, { type: "peer-left" });
  if (people.size === 0) rooms.delete(ws.room);
  console.log(`${ws.name} left room ${ws.room}`);
  ws.room = null;
}

wss.on("connection", (ws) => {
  ws.id = nextId++;
  ws.alive = true;
  ws.on("pong", () => (ws.alive = true));

  ws.on("message", (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }

    if (msg.type === "join" && !ws.room) {
      const room = String(msg.room ?? "").trim().toUpperCase();
      if (!/^[A-Z0-9-]{3,32}$/.test(room)) {
        return send(ws, { type: "error", message: "Room codes use letters, numbers and dashes (3 to 32)." });
      }
      const people = rooms.get(room) ?? new Set();
      if (people.size >= 2) return send(ws, { type: "full" });

      ws.name = String(msg.name ?? "").trim().slice(0, 30) || "Friend";
      ws.room = room;
      people.add(ws);
      rooms.set(room, people);
      const other = otherPerson(ws);
      send(ws, { type: "joined", room, peer: other ? { name: other.name } : null });
      // The person who was already waiting starts the call.
      if (other) send(other, { type: "peer-joined", peer: { name: ws.name } });
      console.log(`${ws.name} joined room ${room} (${people.size}/2)`);
      return;
    }

    // Notes for the other browser: connection details ("signal") and mic/camera on/off ("state").
    if ((msg.type === "signal" || msg.type === "state") && ws.room) {
      const other = otherPerson(ws);
      if (other) send(other, { type: msg.type, data: msg.data });
      return;
    }

    if (msg.type === "leave") leave(ws);
  });

  ws.on("close", () => leave(ws));
});

// Every 30 seconds, check that everyone is still there (closed laptops, lost Wi-Fi...).
const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.alive) {
      ws.terminate();
      continue;
    }
    ws.alive = false;
    ws.ping();
  }
}, 30_000);
wss.on("close", () => clearInterval(heartbeat));

server.listen(PORT, () => {
  console.log(`Video call is running! Open http://localhost:${PORT}`);
});
