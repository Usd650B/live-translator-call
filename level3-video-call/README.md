# Level 3: the video call 📹

Two people type the same **room code** and see and hear each other. No translating yet: this level is about building the call itself. Level 4 adds the robot.

No OpenAI key is needed, and no video service account.

## How a video call works

```
           1. "Hi, I'm Marie, room PANDA-427"          2. "Hi, I'm Wei, room PANDA-427"
  Marie ─────────────────────────▶  phone exchange  ◀───────────────────────── Wei
                                    (server.mjs)
          3. it passes little notes back and forth until the two browsers
             know how to reach each other ("signalling")

  Marie ◀══════════════ 4. video + sound go DIRECTLY between them ══════════════▶ Wei
                                    (WebRTC, peer to peer)
```

- **The phone exchange** (`server.mjs`) only introduces people. It never sees or hears the call.
- **The notes** say things like "here is how my video is packed" (an *offer* and an *answer*) and "you can reach me at this address" (*ICE candidates*).
- **STUN** helps each computer learn its public address on the internet. A free Google one is used by default.
- **TURN** is a relay that carries the video when the two computers really can't reach each other directly. You only need it on strict networks (see below).

| File | What it does |
|---|---|
| `server.mjs` | The phone exchange: rooms of 2, passing notes over a WebSocket. Also serves the page. |
| `public/index.html` | The lobby and the call screen: cameras, mute, camera off, leave, invite link. |
| `.env.example` | Optional settings: port, STUN and TURN servers. |

## Try it on one computer

You need Node.js 22 or newer.

```bash
cd level3-video-call
```
```bash
npm install
```
```bash
npm start
```

1. Open **http://localhost:3000**, type your name and press **Join the call**.
2. Press **Copy invite link** and open it in a **second browser window** (or another browser).
3. Join with another name. You'll see yourself twice! Use headphones, or mute one window, to avoid a loud screech.

## Call a friend on another computer

Browsers only allow the camera on `http://localhost` or on an `https://` address. So to call a friend, your page needs an `https://` link. The easiest way for testing is a free **tunnel**:

1. Install `cloudflared` from Cloudflare's website.
2. With `npm start` still running, open a second terminal and run:

```bash
cloudflared tunnel --url http://localhost:3000
```

3. It prints an `https://….trycloudflare.com` link. Open it yourself, join, and send the invite link to your friend.

Later you can put the app on a real server or a hosting service that supports WebSockets.

## When the call won't connect

If you both see "Couldn't connect", your networks are blocking direct connections. This happens on some office, school and mobile networks. The fix is a **TURN** relay server: get one from a TURN provider, put its details in `.env` (see `.env.example`), and restart.

**About calls between France and China:** Google's STUN server may be blocked in mainland China, and international connections into China can be slow or blocked. For a real Paris–Beijing app, use STUN and TURN servers that are reachable from **both** countries, and test with a friend who is actually there.

## Good to know

- **Only 2 people per room.** For bigger calls, apps use a server that forwards video, such as LiveKit, instead of a direct line between every pair of people.
- **"Mute" really stops your sound** from being sent. Your friend sees "mic off" next to your name.
- **Nothing is recorded.** The server doesn't even see the video.

## Next: Level 4

See [`../level4-translated-call`](../level4-translated-call/).

The robot joins! Each person's browser takes their friend's voice from this call, sends it to the Level 2 translator, and plays the translation with subtitles. Marie hears Wei in French, and Wei hears Marie in Chinese.
