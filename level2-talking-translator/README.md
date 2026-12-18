# Level 2: the talking translator 🎙️

Press the microphone and talk. The robot listens and **says it out loud in another language**, while you are still talking. You also get subtitles of what you said and of the translation.

It uses OpenAI's **`gpt-realtime-translate`**, a voice model made only for interpreting:

- It **hears 70+ languages** and works out by itself which one you're speaking. You only pick the language to hear.
- It can **speak 13 languages**: Chinese, French, English, Spanish, Portuguese, German, Italian, Russian, Japanese, Korean, Hindi, Indonesian and Vietnamese.
- It translates **as you talk**. You don't have to finish your sentence first.

## How it works

```
1. Browser ──"can I have a pass?"──▶ your server ──(secret key)──▶ OpenAI
                                                  ◀── short-lived pass (ek_...)
2. Browser ══ your voice ═══════════════════════════════════════▶ OpenAI
           ◀═ robot's voice + subtitles ═════════════════════════
```

1. **Your server is the key keeper.** It uses your secret key to ask OpenAI for a **pass** that only lives for 60 seconds. The browser gets the pass, never the key.
2. **The browser calls OpenAI directly** with **WebRTC**, the same technology video calls use. Your voice goes out, the translated voice comes back, and the subtitles travel on a side channel called `oai-events`.

| File | What it does |
|---|---|
| `session.mjs` | **The key keeper.** Makes the short-lived pass and lists the 13 languages. |
| `server.mjs` | A tiny web server: shows the page and hands out passes at `/api/session`. |
| `public/index.html` | The page: microphone button, language picker, subtitles, and the WebRTC call to OpenAI. |

## Get it running

You need Node.js 22 or newer and an OpenAI API key with a little credit (see Level 1).

```bash
cd level2-talking-translator
```
```bash
npm install
```
```bash
cp .env.example .env
```

Put your key in `.env`, then:

```bash
npm start
```

Open **http://localhost:3000**, allow the microphone, press **Start** and say something in French. Pick "Chinese" to hear it in Chinese.

> The microphone only works on `localhost` or on an `https://` website. That's a browser safety rule.

## Try this

- **Be Marie:** pick Chinese and speak French. **Be Wei:** pick French and speak Chinese.
- **Switch languages mid-sentence** with the "Say it in" menu. It changes without hanging up.
- **Test the "already that language" rule:** pick English and speak English. The robot stays quiet, on purpose.

## Good to know

- **Wear headphones.** Otherwise the microphone hears the robot. (The robot mostly ignores speech that's already in the target language, but headphones keep it clean.)
- **It costs money per minute** while the microphone is on. Press Stop when you're done, and set a monthly limit on OpenAI's billing page.
- **No custom instructions.** This model can't be given a prompt, a glossary or a choice of voice. Names can sometimes come out wrong.
- **Your voice goes to OpenAI** to be translated. Tell people that before they use your app.

## If something goes wrong

| You see | What to do |
|---|---|
| "The browser blocked the microphone" | Click the lock icon next to the address and allow the microphone. |
| "No OPENAI_API_KEY found" | Make the `.env` file (see above). |
| "your API key is wrong" | Copy the key again, with no spaces. |
| "can't use gpt-realtime-translate yet" | Your OpenAI account doesn't have this model. Check its page on the OpenAI platform. |
| "OpenAI refused the call" | The pass expired or was rejected. Press Start again. |
| Subtitles appear but you hear nothing | Check your volume and headphones, and click the page once (some browsers need a click before playing sound). |

## Next: Level 3

A normal video call between two browsers, with no AI yet: see [`../level3-video-call`](../level3-video-call/). Then in Level 4, the robot joins the call: Marie's voice gets one translator into Chinese for Wei, and Wei's voice gets one into French for Marie.
