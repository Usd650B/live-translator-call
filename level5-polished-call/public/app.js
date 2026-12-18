// The translated video call (Level 5).
//
//  - The CALL (Level 3): our server introduces the two browsers, then video and voices go
//    straight between them with WebRTC.
//  - The TRANSLATOR (Level 2 + 4): my browser sends my FRIEND's voice to OpenAI and plays
//    it in MY language. My friend's browser does the same the other way round.
//  - The POLISH (Level 5): change language mid-call, conversation history, caption sizes,
//    talking lights, the AI notice and a translator that repairs itself.

import { startTranslator } from "/translator.js";

const $ = (id) => document.getElementById(id);
const WORDS = ["PANDA", "TIGER", "MANGO", "ROCKET", "COMET", "LOTUS", "MAPLE", "OTTER", "PIXEL", "BAGUETTE", "DRAGON", "KOALA"];
const newCode = () => WORDS[Math.floor(Math.random() * WORDS.length)] + "-" + (100 + Math.floor(Math.random() * 900));
const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
};

// The call
let ws = null, pc = null, local = null, iceServers = [], pending = [], inCall = false, myName = "", roomCode = "";
// The people and their languages
let languages = {}, myLang = "fr", peerName = "", peerLang = "";
// The translator robot
let translator = null, starting = false, wantTranslator = true, robotTalking = false, retries = 0, retryTimer = 0;
// Talking lights
let audioCtx = null, meters = [];
// What my friend's buttons look like right now (mic, camera, their robot talking)
let lastPeerState = { mic: true, cam: true, robot: false };

const langName = (code) => (languages[code] || code).replace(/ \(.*\)/, "");

// ================= lobby =================
const params = new URLSearchParams(location.search);
$("room").value = (params.get("room") || newCode()).toUpperCase();
$("name").value = store.get("name") || "";
$("newCode").addEventListener("click", () => ($("room").value = newCode()));
$("joinForm").addEventListener("submit", (e) => { e.preventDefault(); join(); });

fetch("/api/config").then((r) => r.json()).then((cfg) => {
  languages = cfg.languages;
  iceServers = cfg.iceServers;
  for (const [code, label] of Object.entries(languages)) {
    $("lang").add(new Option(label, code));
    $("callLang").add(new Option(label, code));
  }
  const saved = store.get("lang");
  $("lang").value = languages[saved] ? saved : "fr";
}).catch(() => lobbyError("Can't reach the server. Is npm start running?"));

function lobbyError(msg) { $("lobbyErr").textContent = msg || ""; $("lobbyErr").hidden = !msg; }
function callError(msg) { $("callErr").textContent = msg || ""; $("callErr").hidden = !msg; }
function setStatus(text, kind = "") { $("status").textContent = text; $("dot").className = "dot " + kind; }

async function join() {
  lobbyError("");
  myName = $("name").value.trim();
  roomCode = $("room").value.trim().toUpperCase();
  myLang = $("lang").value;
  store.set("name", myName);
  store.set("lang", myLang);
  $("join").disabled = true;
  try {
    // 1. Camera, microphone, and the "talking light" for me.
    local = await getCameraAndMic();
    $("local").srcObject = local;
    audioCtx = new AudioContext(); // made now, because you just clicked: browsers allow sound after a click
    watchTalking(local, (on) => $("meBox").classList.toggle("talking", on));

    // 2. Call the phone exchange and ask to join the room.
    ws = new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/ws");
    ws.onopen = () => send("join", { room: roomCode, name: myName, language: myLang });
    let queue = Promise.resolve(); // handle the notes one at a time, in order
    ws.onmessage = (e) => (queue = queue.then(() => onMessage(JSON.parse(e.data))).catch((err) => {
      console.error(err);
      callError("Something went wrong while connecting. Press Leave and join again.");
    }));
    ws.onclose = () => { if (inCall) { setStatus("Lost the connection to the server", "bad"); callError("The server went away. Press Leave and join again."); } };
    ws.onerror = () => { if (!inCall) { stopEverything(); lobbyError("Can't reach the server. Is npm start running?"); } };
  } catch (err) {
    stopEverything();
    lobbyError(err.message);
  } finally {
    $("join").disabled = false;
  }
}

async function getCameraAndMic() {
  const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
  try {
    return await navigator.mediaDevices.getUserMedia({ audio, video: { width: { ideal: 1280 }, height: { ideal: 720 } } });
  } catch (e) {
    if (!navigator.mediaDevices) throw new Error("The camera only works on http://localhost or an https:// address.");
    if (e.name === "NotAllowedError") throw new Error("The browser blocked the camera or microphone. Click the lock icon next to the address and allow them.");
    try {
      return await navigator.mediaDevices.getUserMedia({ audio }); // no camera? join with sound only
    } catch {
      throw new Error("No camera or microphone found.");
    }
  }
}

// ================= notes from the phone exchange =================
const send = (type, fields) => ws?.readyState === 1 && ws.send(JSON.stringify({ type, ...fields }));
const signal = (data) => send("signal", { data });
const sendState = () => send("state", { data: { mic: micOn(), cam: camOn(), robot: robotTalking } });

async function onMessage(msg) {
  if (msg.type === "full") { stopEverything(); return lobbyError(`Room ${roomCode} already has 2 people. Try another code.`); }
  if (msg.type === "error") { stopEverything(); return lobbyError(msg.message); }

  if (msg.type === "joined") {
    inCall = true;
    $("lobby").hidden = true;
    $("call").hidden = false;
    $("roomName").textContent = "Room " + msg.room;
    $("callLang").value = myLang;
    showMyTag();
    history.replaceState(null, "", "?room=" + encodeURIComponent(msg.room));
    if (msg.peer) { showPeer(msg.peer); setStatus(`Connecting to ${msg.peer.name}…`); }
    else waiting();
    renderLines();
    return;
  }

  if (msg.type === "peer-joined") {
    // My friend arrived. I was here first, so I start the call.
    showPeer(msg.peer);
    setStatus(`Connecting to ${msg.peer.name}…`);
    makeConnection();
    await pc.setLocalDescription(await pc.createOffer());
    signal({ description: pc.localDescription });
    return;
  }

  if (msg.type === "signal") {
    const { description, candidate } = msg.data;
    if (description) {
      if (!pc) makeConnection();
      await pc.setRemoteDescription(description);
      if (description.type === "offer") {
        await pc.setLocalDescription(await pc.createAnswer());
        signal({ description: pc.localDescription });
      }
      for (const c of pending.splice(0)) await pc.addIceCandidate(c).catch(() => {});
    } else if (candidate) {
      if (pc?.remoteDescription) await pc.addIceCandidate(candidate).catch(() => {});
      else pending.push(candidate);
    }
    return;
  }

  if (msg.type === "state") return showPeerState(msg.data);

  if (msg.type === "peer-language") {
    peerLang = msg.language;
    addNote(`${peerName} now speaks ${langName(peerLang)}.`);
    languagesChanged(false);
    return;
  }

  if (msg.type === "caption") {
    // My friend's translator heard ME: this is what I said, and what my friend heard.
    const said = String(msg.data?.said ?? "").slice(0, 2000), heard = String(msg.data?.heard ?? "").slice(0, 2000);
    if (said || heard) addLine({ who: "me", said, heard });
    return;
  }

  if (msg.type === "peer-left") {
    closeConnection();
    addNote(`${peerName || "Your friend"} left.`);
    waiting(`${peerName || "Your friend"} left. Waiting for someone to join…`);
  }
}

// ================= the direct line between the two computers =================
function makeConnection() {
  closeConnection();
  pc = new RTCPeerConnection({ iceServers });
  pending = [];
  for (const track of local.getTracks()) pc.addTrack(track, local);
  pc.onicecandidate = (e) => e.candidate && signal({ candidate: e.candidate });
  pc.ontrack = ({ track, streams }) => {
    $("remote").srcObject = streams[0];
    $("wait").hidden = lastPeerState.cam;
    if (track.kind === "audio") watchTalking(streams[0], (on) => $("stage").classList.toggle("talking", on));
    maybeStartTranslator();
  };
  pc.onconnectionstatechange = () => {
    if (!pc) return;
    const s = pc.connectionState;
    if (s === "connected") { setStatus(callStatus(), "on"); callError(""); sendState(); }
    if (s === "disconnected") setStatus("Connection wobbly… hold on", "");
    if (s === "failed") {
      setStatus("Couldn't connect", "bad");
      callError("Your computers couldn't reach each other. On very strict networks you need a TURN relay server: see the README.");
    }
  };
}

function closeConnection() {
  stopTranslator();
  finishLine();
  pc?.close();
  pc = null;
  pending = [];
  $("remote").srcObject = null;
  $("stage").classList.remove("talking");
  meters.filter((m) => m.remote).forEach((m) => m.stop());
  meters = meters.filter((m) => !m.remote);
}

function showPeer({ name, language }) {
  peerName = name;
  peerLang = language;
  $("face").textContent = name.slice(0, 1).toUpperCase();
  $("waitText").textContent = `${name} is joining…`;
  $("remoteTag").hidden = false;
  showPeerState({ mic: true, cam: true, robot: false });
  updateTranslatorButton();
}

function showPeerState(update) {
  const { mic, cam, robot } = (lastPeerState = { ...lastPeerState, ...update });
  const tag = $("remoteTag");
  tag.textContent = "";
  const name = document.createElement("span");
  name.textContent = `${peerName} · ${langName(peerLang)}`;
  tag.append(name);
  if (!mic) tag.append(chip("off", "mic off"));
  if (robotTalking) tag.append(chip("bot", "translating…"));
  $("wait").hidden = cam && !!$("remote").srcObject;
  if (!cam) $("waitText").textContent = `${peerName} turned the camera off`;
  // My friend's robot is speaking MY words right now: better to pause.
  $("hint").hidden = !robot;
  $("hint").textContent = `${peerName} is hearing your translation… pause a moment`;
}
const chip = (cls, text) => Object.assign(document.createElement("span"), { className: cls, textContent: text });

function showMyTag() { $("localTag").textContent = `${myName} (you) · ${langName(myLang)}`; }

function waiting(text = "Waiting for your friend. Copy the invite link and send it to them!") {
  peerName = "";
  peerLang = "";
  $("wait").hidden = false;
  $("hint").hidden = true;
  $("face").textContent = "?";
  $("waitText").textContent = text;
  $("remoteTag").hidden = true;
  setStatus("Waiting for your friend");
  updateTranslatorButton();
}

// ================= the translator robot =================
const sameLanguage = () => peerLang && peerLang === myLang;

function callStatus() {
  if (sameLanguage()) return `Connected to ${peerName} · you both speak ${langName(myLang)}`;
  return `Connected to ${peerName} · ${langName(peerLang)} → ${langName(myLang)}`;
}

async function maybeStartTranslator() {
  const track = $("remote").srcObject?.getAudioTracks()[0];
  if (!wantTranslator || translator || starting || !track || !peerLang || sameLanguage()) return;
  starting = true;
  updateTranslatorButton();
  try {
    const t = await startTranslator({
      track,
      language: myLang,
      onSaid: (text) => heardBit("said", text),
      onHeard: (text) => heardBit("heard", text),
      onTalking: (on) => { robotTalking = on; applyVolumes(); showPeerState({}); sendState(); },
      onProblem: (msg, broken) => (broken ? translatorDropped(msg) : callError(msg)),
    });
    // Did my friend leave, or did I switch it off, while it was starting?
    if (!wantTranslator || sameLanguage() || $("remote").srcObject?.getAudioTracks()[0] !== track) t.stop();
    else {
      translator = t;
      callError("");
      setTimeout(() => translator === t && (retries = 0), 60_000); // worked for a minute: reset the repair counter
    }
  } catch (err) {
    if (retries > 0) translatorDropped(err.message); // a repair attempt failed: maybe try again
    else callError(err.message + " The call still works, just without translation.");
  } finally {
    starting = false;
    updateTranslatorButton();
    applyVolumes();
  }
}

// The translator stopped by itself. Try to repair it, 3 times at most.
function translatorDropped(msg) {
  translator?.stop();
  translator = null;
  robotTalking = false;
  applyVolumes();
  updateTranslatorButton();
  if (wantTranslator && retries < 3 && $("remote").srcObject) {
    retries++;
    setStatus("Reconnecting the translator…", "");
    clearTimeout(retryTimer);
    retryTimer = setTimeout(() => { setStatus(callStatus(), "on"); maybeStartTranslator(); }, 1500 * retries);
  } else {
    retries = 0;
    callError(msg + " The call still works. Press Translator to try again.");
  }
}

function stopTranslator() {
  clearTimeout(retryTimer);
  translator?.stop();
  translator = null;
  robotTalking = false;
  $("subSaid").textContent = $("subHeard").textContent = "";
  updateTranslatorButton();
  applyVolumes();
  sendState();
}

// Someone changed language: start, stop or switch the translator.
// (The robot works out which language it HEARS by itself. We only tell it what to SAY.)
function languagesChanged(mine) {
  if (pc?.connectionState === "connected") setStatus(callStatus(), "on");
  showPeerState({});
  if (sameLanguage()) stopTranslator();
  else if (translator) {
    if (mine && !translator.setLanguage(myLang)) { stopTranslator(); maybeStartTranslator(); }
  } else maybeStartTranslator();
  renderLines();
  updateTranslatorButton();
}

function updateTranslatorButton() {
  const b = $("tr");
  b.disabled = !peerLang || sameLanguage() || starting;
  b.setAttribute("aria-pressed", String(!!translator));
  b.textContent = !peerLang ? "Translator"
    : sameLanguage() ? "No translator needed"
    : starting ? "Translator starting…"
    : translator ? `Translator on (${langName(myLang)})`
    : "Translator off";
}

// While the robot speaks, my friend's real voice goes quiet (but not silent).
function applyVolumes() {
  $("remote").volume = translator && robotTalking ? Number($("mix").value) / 100 : 1;
}

// A new bit of words from the translator: show it on the video and in the history.
// A new sentence starts with clean subtitles.
function heardBit(part, text) {
  if (!live) $("subSaid").textContent = $("subHeard").textContent = "";
  subtitle(part === "said" ? "subSaid" : "subHeard", text);
  liveLine(part, text);
}

// Subtitles on the video: keep the last bit, clear after a few quiet seconds.
const clearTimers = {};
function subtitle(id, text) {
  const el = $(id);
  let s = el.textContent + text;
  if (s.length > 110) s = s.slice(-110).replace(/^\S*\s/, "");
  el.textContent = s;
  clearTimeout(clearTimers[id]);
  clearTimers[id] = setTimeout(() => (el.textContent = ""), 6000);
}

// ================= conversation history =================
// While my friend talks, the words build up in a "live" line. After 2.5 quiet seconds the
// line is finished: it goes into the history, and I send it to my friend, so they can see
// how their words reached me.
const lines = [];
let live = null, liveTimer = 0;

function liveLine(part, text) {
  live ??= { who: "peer", name: peerName, said: "", heard: "", time: new Date() };
  live[part] += text;
  clearTimeout(liveTimer);
  liveTimer = setTimeout(finishLine, 2500);
  renderLines();
}

function finishLine() {
  clearTimeout(liveTimer);
  if (!live) return;
  const line = { ...live, said: live.said.trim(), heard: live.heard.trim() };
  live = null;
  if (line.said || line.heard) {
    lines.push(line);
    send("caption", { data: { said: line.said, heard: line.heard } });
  }
  renderLines();
}

function addLine({ who, said, heard }) {
  lines.push({ who, name: who === "me" ? myName : peerName, said, heard, time: new Date() });
  renderLines();
}
function addNote(text) {
  lines.push({ who: "note", said: text, time: new Date() });
  renderLines();
}

const clock = (d) => d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

function renderLines() {
  const ul = $("lines");
  const atBottom = ul.scrollHeight - ul.scrollTop - ul.clientHeight < 40;
  ul.textContent = "";
  const all = live ? [...lines, { ...live, live: true }] : lines;
  if (!all.length) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = sameLanguage()
      ? "You speak the same language, so there's no translation to show."
      : "What you both say, and how it was translated, will appear here.";
    ul.append(li);
    return;
  }
  for (const l of all) {
    const li = document.createElement("li");
    if (l.who === "note") {
      li.className = "empty";
      li.textContent = `${clock(l.time)} · ${l.said}`;
    } else {
      li.className = (l.who === "me" ? "you" : "friend") + (l.live ? " live" : "");
      const who = document.createElement("div");
      who.className = "who";
      who.append(Object.assign(document.createElement("b"), { textContent: l.who === "me" ? "You" : l.name }), ` · ${clock(l.time)}`);
      const said = Object.assign(document.createElement("div"), { className: "said", textContent: l.said + (l.live ? " …" : "") });
      const heard = Object.assign(document.createElement("div"), {
        className: "heard",
        textContent: l.who === "me" ? `${peerName || "Your friend"} heard: ${l.heard}` : l.heard,
      });
      li.append(who, said);
      if (l.heard) li.append(heard);
    }
    ul.append(li);
  }
  if (atBottom || live) ul.scrollTop = ul.scrollHeight;
}

function transcriptText() {
  const out = [`Conversation in room ${roomCode}, ${new Date().toLocaleDateString()}`, ""];
  for (const l of lines) {
    if (l.who === "note") { out.push(`[${clock(l.time)}] (${l.said})`); continue; }
    out.push(`[${clock(l.time)}] ${l.who === "me" ? myName + " (you)" : l.name}: ${l.said}`);
    if (l.heard) out.push(`        → ${l.heard}`);
  }
  return out.join("\n");
}

$("copyT").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText(transcriptText()); flash($("copyT"), "Copied!", "Copy"); }
  catch { flash($("copyT"), "Can't copy", "Copy"); }
});
$("saveT").addEventListener("click", () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([transcriptText()], { type: "text/plain;charset=utf-8" }));
  a.download = `conversation-${roomCode}-${new Date().toISOString().slice(0, 10)}.txt`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
function flash(button, text, back) { button.textContent = text; setTimeout(() => (button.textContent = back), 1500); }

// ================= talking lights =================
// Measure how loud a voice is, 10 times a second. "Talking" lasts a little after the
// voice stops, so the light doesn't flicker between words.
function watchTalking(stream, onChange) {
  if (!audioCtx) return;
  audioCtx.resume().catch(() => {});
  const analyser = audioCtx.createAnalyser();
  analyser.fftSize = 512;
  const source = audioCtx.createMediaStreamSource(stream);
  source.connect(analyser);
  const data = new Uint8Array(analyser.fftSize);
  let talking = false, lastLoud = 0;
  const timer = setInterval(() => {
    analyser.getByteTimeDomainData(data);
    let peak = 0;
    for (const v of data) peak = Math.max(peak, Math.abs(v - 128));
    const now = performance.now();
    if (peak > 10) lastLoud = now;
    const on = now - lastLoud < 400;
    if (on !== talking) onChange((talking = on));
  }, 100);
  const meter = { remote: stream !== local, stop() { clearInterval(timer); source.disconnect(); onChange(false); } };
  meters.push(meter);
  return meter;
}

// ================= buttons =================
const micOn = () => local?.getAudioTracks().some((t) => t.enabled) ?? false;
const camOn = () => local?.getVideoTracks().some((t) => t.enabled) ?? false;

$("mic").addEventListener("click", () => {
  const on = !micOn();
  local.getAudioTracks().forEach((t) => (t.enabled = on));
  $("mic").textContent = on ? "Mute" : "Unmute";
  $("mic").setAttribute("aria-pressed", String(!on));
  sendState();
});
$("cam").addEventListener("click", () => {
  if (!local.getVideoTracks().length) return callError("You joined without a camera.");
  const on = !camOn();
  local.getVideoTracks().forEach((t) => (t.enabled = on));
  $("cam").textContent = on ? "Camera off" : "Camera on";
  $("cam").setAttribute("aria-pressed", String(!on));
  sendState();
});
$("tr").addEventListener("click", () => {
  callError("");
  retries = 0;
  wantTranslator = !translator;
  if (wantTranslator) maybeStartTranslator();
  else stopTranslator();
});
$("mix").addEventListener("input", applyVolumes);

$("callLang").addEventListener("change", () => {
  myLang = $("callLang").value;
  $("lang").value = myLang;
  store.set("lang", myLang);
  send("language", { language: myLang });
  showMyTag();
  addNote(`You now hear ${langName(myLang)}.`);
  languagesChanged(true);
});

const SIZES = [["cap-s", "Small"], ["cap-m", "Medium"], ["cap-l", "Large"]];
let size = Math.max(0, SIZES.findIndex(([c]) => c === store.get("captions")));
if (store.get("captions") === null) size = 1;
function applySize() {
  for (const [c] of SIZES) $("stage").classList.remove(c);
  $("stage").classList.add(SIZES[size][0]);
  $("capBtn").textContent = "Captions: " + SIZES[size][1];
}
applySize();
$("capBtn").addEventListener("click", () => { size = (size + 1) % SIZES.length; store.set("captions", SIZES[size][0]); applySize(); });

if (store.get("panel") === "closed") togglePanel(false);
function togglePanel(open) {
  $("panel").hidden = !open;
  $("roomBox").classList.toggle("nopanel", !open);
  $("panelBtn").setAttribute("aria-pressed", String(open));
  store.set("panel", open ? "open" : "closed");
}
$("panelBtn").addEventListener("click", () => togglePanel($("panel").hidden));

$("invite").addEventListener("click", async () => {
  const link = location.origin + location.pathname + "?room=" + encodeURIComponent(roomCode);
  try { await navigator.clipboard.writeText(link); flash($("invite"), "Copied!", "Copy invite link"); }
  catch { prompt("Copy this link and send it to your friend:", link); }
});
$("leave").addEventListener("click", () => {
  send("leave", {});
  stopEverything();
  $("call").hidden = true;
  $("lobby").hidden = false;
});
addEventListener("beforeunload", () => inCall && send("leave", {}));

function stopEverything() {
  inCall = false;
  closeConnection();
  ws?.close();
  ws = null;
  meters.forEach((m) => m.stop());
  meters = [];
  audioCtx?.close().catch(() => {});
  audioCtx = null;
  local?.getTracks().forEach((t) => t.stop());
  local = null;
  $("local").srcObject = null;
  callError("");
  lines.length = 0;
  live = null;
  wantTranslator = true;
  retries = 0;
  $("mic").textContent = "Mute"; $("mic").setAttribute("aria-pressed", "false");
  $("cam").textContent = "Camera off"; $("cam").setAttribute("aria-pressed", "false");
}
