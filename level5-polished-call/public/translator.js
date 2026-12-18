// The translator robot that sits in YOUR browser during the call.
//
// It takes your friend's voice (an audio track from the video call), sends it to
// OpenAI's gpt-realtime-translate, and plays the translation into your language.
// It's the same idea as Level 2, but the sound comes from the call, not your microphone.

const CALLS_URL = "https://api.openai.com/v1/realtime/translations/calls";

/**
 * @param {object} o
 * @param {MediaStreamTrack} o.track   your friend's voice, from the video call
 * @param {string} o.language          the language YOU want to hear, like "fr" or "zh"
 * @param {(text: string) => void} o.onSaid      bits of what your friend said (their language)
 * @param {(text: string) => void} o.onHeard     bits of the translation (your language)
 * @param {(talking: boolean) => void} o.onTalking  true while the translated voice is speaking
 * @param {(message: string, broken: boolean) => void} o.onProblem   something went wrong after
 *        starting. broken = true means the translator stopped and needs to be started again.
 * @returns {Promise<{ stop: () => void, setLanguage: (language: string) => boolean }>}
 */
export async function startTranslator({ track, language, onSaid, onHeard, onTalking, onProblem }) {
  // 1. Ask our server (the key keeper) for a short-lived pass.
  const res = await fetch("/api/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ language }),
  });
  const pass = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(pass.error || "Could not start the translator.");

  // 2. Open a line to OpenAI and give it your friend's voice.
  const pc = new RTCPeerConnection();
  const events = pc.createDataChannel("oai-events");
  pc.addTrack(track, new MediaStream([track]));

  const voice = new Audio();
  voice.autoplay = true;
  let meter = null;
  let stopped = false;

  pc.ontrack = ({ streams }) => {
    voice.srcObject = streams[0];
    voice.play().catch(() => {});
    meter = listenForTalking(streams[0], onTalking);
  };

  events.onmessage = ({ data }) => {
    let e;
    try { e = JSON.parse(data); } catch { return; }
    if (e.type === "session.input_transcript.delta") onSaid(e.delta);
    else if (e.type === "session.output_transcript.delta") onHeard(e.delta);
    else if (e.type === "error") onProblem("OpenAI: " + (e.error?.message || "something went wrong"), false);
  };

  pc.onconnectionstatechange = () => {
    if (!stopped && (pc.connectionState === "failed" || pc.connectionState === "closed")) {
      controller.stop();
      onProblem("The translator disconnected.", true);
    }
  };

  const controller = {
    // Switch the language you hear, without hanging up.
    setLanguage(newLanguage) {
      if (events.readyState !== "open") return false;
      events.send(JSON.stringify({ type: "session.update", session: { audio: { output: { language: newLanguage } } } }));
      return true;
    },
    stop() {
      if (stopped) return;
      stopped = true;
      try { events.send(JSON.stringify({ type: "session.close" })); } catch {}
      events.close();
      pc.close(); // this does NOT stop your friend's track: the call goes on
      voice.srcObject = null;
      meter?.stop();
      onTalking(false);
    },
  };

  try {
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    const answer = await fetch(CALLS_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${pass.client_secret}`, "Content-Type": "application/sdp" },
      body: offer.sdp,
    });
    const sdp = await answer.text();
    if (!answer.ok) throw new Error(`OpenAI refused the translator (${answer.status}).`);
    await pc.setRemoteDescription({ type: "answer", sdp });
  } catch (err) {
    controller.stop();
    throw err.message === "Failed to fetch" ? new Error("Can't reach OpenAI. Check your internet.") : err;
  }
  return controller;
}

// Is the translated voice talking right now? We measure how loud it is, many times a second.
// It counts as "talking" until it has been quiet for a little while, so it doesn't flicker.
function listenForTalking(stream, onTalking) {
  const ctx = new AudioContext();
  ctx.resume().catch(() => {}); // allowed, because you already clicked "Join"
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 512;
  ctx.createMediaStreamSource(stream).connect(analyser);
  const data = new Uint8Array(analyser.fftSize);
  let talking = false, lastLoud = 0;

  const timer = setInterval(() => {
    analyser.getByteTimeDomainData(data);
    let peak = 0;
    for (const v of data) peak = Math.max(peak, Math.abs(v - 128));
    const now = performance.now();
    if (peak > 6) lastLoud = now;
    const isTalking = now - lastLoud < 700;
    if (isTalking !== talking) onTalking((talking = isTalking));
  }, 50);

  return { stop() { clearInterval(timer); ctx.close().catch(() => {}); } };
}
