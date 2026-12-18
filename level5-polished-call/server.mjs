// Level 5 = Level 4, polished. Still Level 3's "phone exchange" + Level 2's "key keeper".
//
// Video and sound do NOT go through this server. It only:
//  1. introduces two browsers to each other so they can call peer to peer (signalling),
//  2. tells each person which language the other one speaks,
//  3. hands out short-lived passes so each browser can open its own translator.

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { WebSocketServer } from "ws";
import { createTranslationPass, LANGUAGES, FriendlyError } from "./session.mjs";

const PORT = Number(process.env.PORT) || 3000;
const files = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/index.html": ["index.html", "text/html; charset=utf-8"],
  "/translator.js": ["translator.js", "text/javascript; charset=utf-8"],
  "/app.js": ["app.js", "text/javascript; charset=utf-8"],
};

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

// ---- the web page and the key keeper ----
function sendJson(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}

async function readJson(req) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 10_000) throw new Error("Request too big.");
  }
  return JSON.parse(raw || "{}");
}

const server = createServer(async (req, res) => {
  try {
    const path = new URL(req.url, "http://x").pathname;
    if (req.method === "GET" && files[path]) {
      const [file, type] = files[path];
      res.writeHead(200, { "Content-Type": type, "Cache-Control": "no-store" });
      return res.end(await readFile(new URL("./public/" + file, import.meta.url), "utf8"));
    }
    if (req.method === "GET" && path === "/api/config") {
      return sendJson(res, 200, { iceServers: iceServers(), languages: LANGUAGES });
    }
    if (req.method === "POST" && path === "/api/session") {
      let body;
      try {
        body = await readJson(req);
      } catch {
        return sendJson(res, 400, { error: "The server couldn't read that request." });
      }
      try {
        return sendJson(res, 200, await createTranslationPass(body.language));
      } catch (err) {
        if (!(err instanceof FriendlyError)) throw err;
        console.log("Problem: " + err.message);
        return sendJson(res, 400, { error: err.message });
      }
    }
    sendJson(res, 404, { error: "Not found" });
  } catch (err) {
    console.error(err);
    sendJson(res, 500, { error: "Something went wrong on the server." });
  }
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
      ws.language = LANGUAGES[msg.language] ? msg.language : "en";
      ws.room = room;
      people.add(ws);
      rooms.set(room, people);
      const other = otherPerson(ws);
      send(ws, { type: "joined", room, peer: other ? { name: other.name, language: other.language } : null });
      // The person who was already waiting starts the call.
      if (other) send(other, { type: "peer-joined", peer: { name: ws.name, language: ws.language } });
      console.log(`${ws.name} (${ws.language}) joined room ${room} (${people.size}/2)`);
      return;
    }

    // Notes for the other browser: connection details ("signal"), mic/camera/robot on or off
    // ("state"), and finished subtitle lines for the conversation history ("caption").
    if ((msg.type === "signal" || msg.type === "state" || msg.type === "caption") && ws.room) {
      const other = otherPerson(ws);
      if (other) send(other, { type: msg.type, data: msg.data });
      return;
    }

    // Someone changed their language in the middle of the call: tell the other person.
    if (msg.type === "language" && ws.room && LANGUAGES[msg.language]) {
      ws.language = msg.language;
      const other = otherPerson(ws);
      if (other) send(other, { type: "peer-language", language: ws.language });
      console.log(`${ws.name} now speaks ${ws.language}`);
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
  console.log(`Polished translated call is running! Open http://localhost:${PORT}`);
  if (!process.env.OPENAI_API_KEY) console.log("Warning: OPENAI_API_KEY is not set yet: the call works, but without translation (see README).");
});
