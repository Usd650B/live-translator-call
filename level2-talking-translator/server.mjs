// A tiny web server. It shows the page in public/ and hands out short-lived
// translation passes. The secret API key stays HERE: the web page never sees it.

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { createTranslationPass, LANGUAGES, FriendlyError } from "./session.mjs";

const PORT = Number(process.env.PORT) || 3000;
const page = new URL("./public/index.html", import.meta.url);

function send(res, status, body, type = "application/json; charset=utf-8") {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(typeof body === "string" ? body : JSON.stringify(body));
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
    if (req.method === "GET" && (req.url === "/" || req.url === "/index.html")) {
      return send(res, 200, await readFile(page, "utf8"), "text/html; charset=utf-8");
    }
    if (req.method === "GET" && req.url === "/api/languages") {
      return send(res, 200, LANGUAGES);
    }
    if (req.method === "POST" && req.url === "/api/session") {
      let body;
      try {
        body = await readJson(req);
      } catch {
        return send(res, 400, { error: "The server couldn't read that request." });
      }
      try {
        return send(res, 200, await createTranslationPass(body.language));
      } catch (err) {
        if (!(err instanceof FriendlyError)) throw err;
        console.log("Problem: " + err.message);
        return send(res, 400, { error: err.message });
      }
    }
    send(res, 404, { error: "Not found" });
  } catch (err) {
    console.error(err);
    send(res, 500, { error: "Something went wrong on the server." });
  }
});

server.listen(PORT, () => {
  console.log(`Talking translator is running! Open http://localhost:${PORT}`);
  if (!process.env.OPENAI_API_KEY) console.log("Warning: OPENAI_API_KEY is not set yet (see README).");
});
