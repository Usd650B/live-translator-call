# Level 4: the translated video call 🌍

**This is the app.** Marie in Paris speaks French, Wei in Beijing speaks Chinese. They see each other, each one speaks their own language, and each one **hears the other in their own language**, with subtitles.

## How it works

```
                 video + real voices go straight between the two computers (Level 3)
     Marie  ◀═══════════════════════════════════════════════════════════════▶  Wei
       │                                                                        │
       │ Wei's voice                                               Marie's voice│
       ▼                                                                        ▼
  Marie's translator ◀──▶ OpenAI                           OpenAI ◀──▶ Wei's translator
  (Chinese → French)                                                (French → Chinese)
       │                                                                        │
       ▼                                                                        ▼
  Marie hears Wei in French                                 Wei hears Marie in Chinese
  + subtitles                                                            + subtitles
```

- **Each browser translates the *other* person.** Marie's browser takes Wei's voice from the call, sends it to OpenAI's `gpt-realtime-translate` (just like Level 2), and plays the French translation. Wei's browser does the same the other way round.
- **The real voice goes quiet while the robot talks.** You still hear your friend a little underneath (15% by default, with the "Real voice" slider), and at full volume again when the robot is quiet. So you never miss a laugh, and you still hear words the robot doesn't translate.
- **Same language? No robot.** If both people choose French, no translator is started, so it costs nothing.
- **The server never touches the video or voices.** It only introduces the two browsers (Level 3) and hands out 60-second passes for the translator (Level 2). Your API key stays on the server.

| File | What it does |
|---|---|
| `server.mjs` | The phone exchange (rooms of 2, now also sharing each person's language) + the key keeper (`/api/session`). |
| `session.mjs` | Makes the short-lived translator pass and lists the 13 languages. Same as Level 2. |
| `public/translator.js` | **The robot in your browser.** Takes your friend's voice, sends it to OpenAI, plays the translation, sends back subtitles, and tells the page when the robot is talking. |
| `public/index.html` | The lobby (name, language, room code) and the call screen with subtitles, Translator on/off and the Real voice slider. |

## Get it running

You need Node.js 22 or newer and an OpenAI API key (see Level 1).

```bash
cd level4-translated-call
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

### Try it alone first

1. Open **http://localhost:3000**. Type a name, pick **French**, and join.
2. Press **Copy invite link** and open it in a **second browser window**. Pick **Chinese** and join.
3. **Wear headphones** and talk. Speak French: the Chinese window shows and says it in Chinese. Speak Chinese, or English (it understands 70+ languages): the French window says it in French.

### Then call a real friend

Your friend needs an `https://` link to use their camera. Use a tunnel for testing, as in [Level 3](../level3-video-call/README.md#call-a-friend-on-another-computer). The same tips about TURN servers and connections into China apply here too.

## Good to know

- **Headphones matter even more here.** Without them, the robot's voice can come out of your speakers, go into your microphone, and get translated again for your friend.
- **Cost:** each person who hears a translation runs one translator, billed per minute while it's on. Turn it off with the **Translator** button when you don't need it, and set a monthly limit on OpenAI's billing page.
- **There's a small delay.** The robot waits for enough words to make sense before speaking, about a second or two. Pausing between sentences helps, like with a walkie-talkie.
- **Names can come out wrong**, and this model can't be given a list of names yet.
- **Tell people** that their voice is sent to OpenAI to be translated.

## If something goes wrong

| You see | What to do |
|---|---|
| "…The call still works, just without translation." | The translator couldn't start. The message says why: often the key in `.env`, credit, or model access (see Level 2's table). |
| "The translator disconnected." | Press **Translator** to turn it back on. |
| Subtitles but no translated voice | Check your volume, and that you clicked on the page at least once. |
| "Couldn't connect" | The call itself can't get through: see the TURN tips in Level 3. |

## Next: Level 5

[Level 5](../level5-polished-call/README.md) makes it lovely: change language without leaving, a conversation history you can copy or download, caption sizes, talking lights with a "pause a moment" hint, an AI notice before joining, and a translator that reconnects by itself.
