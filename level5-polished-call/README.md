# Level 5: the polished translated call ✨

The same call as [Level 4](../level4-translated-call/README.md): Marie speaks French, Wei speaks Chinese, and each one hears the other in their own language. Level 5 makes it nicer to use. **Use this folder for real calls.**

## What's new

| | What it does | Why it helps |
|---|---|---|
| 🌐 **Change language mid-call** | The **I hear** menu at the top. Switch from French to German, and your robot starts speaking German at once, without hanging up. Your friend's screen updates too. | Someone joins with the wrong language, or a third language comes up. |
| 📜 **Conversation history** | A panel that lists everything both of you said, and what the other person heard. **Copy** or **Download** it as a text file. | You can scroll back, and keep notes of the meeting. |
| 👂 **"Wei heard: …"** | Your own lines show the translation your friend heard. | You can check the robot got your words right. |
| 🔠 **Caption size** | The **Captions** button: Small, Medium, Large. It's remembered for next time. | Easier to read on a TV, a laptop far away, or for older eyes. |
| 🟢 **Talking lights** | A green frame lights up around whoever is talking. While your words are being spoken to your friend, you see a yellow **"Wei is hearing your translation… pause a moment"**. | People stop talking over the robot. |
| ✅ **AI notice** | Before joining, everyone ticks: *"I understand that what I say is sent to OpenAI to be translated by AI, and that translations can have mistakes."* | People should know an AI hears them, and that it can make mistakes. |
| 🔧 **Self-repair** | If the translator drops (bad Wi-Fi), it shows **"Reconnecting the translator…"** and comes back by itself, up to 3 tries. | You don't have to notice and press a button mid-sentence. |

## How the new parts work

```
  MARIE'S BROWSER                    OUR SERVER                 WEI'S BROWSER

  my robot heard Wei say            "caption"                   history shows:
  a sentence and I heard  ───────▶  passes it on  ───────▶  "You: ...
  the French                                                 Marie heard: ..."

  I picked German in                "language"                  tag shows:
  the "I hear" menu      ───────▶  passes it on  ───────▶  "Marie · German"

  my robot is speaking               "state"                    yellow hint:
  Wei's words to me      ───────▶  passes it on  ───────▶  "pause a moment"
```

- **Changing language** sends one small message to OpenAI (`session.update`) to change the language the robot *speaks*. The robot works out which language it *hears* by itself, so when your friend changes language, nothing needs to change on your side. If you both end up on the same language, both robots switch off; switch back and they start again.
- **The history** is built by each person's robot. My robot hears Wei, so I'm the one who knows what Wei said and what I heard. After 2.5 quiet seconds the sentence is finished: it goes into my history, and my browser sends a copy to Wei, so Wei can see how his words reached me. The history lives only in your browser: it's gone when you leave, unless you download it.
- **Talking lights** measure how loud each voice is, ten times a second, right in your browser. Nothing is sent anywhere for that.

| File | What it does |
|---|---|
| `server.mjs` | Same phone exchange and key keeper as Level 4, and it now also passes on `caption` and `language` notes between the two people. |
| `session.mjs` | Makes the short-lived translator pass. Same as Level 2. |
| `public/translator.js` | The robot in your browser (Level 4), now with `setLanguage()` to switch language without hanging up. |
| `public/app.js` | Everything the page does: joining, the call, the robot, history, captions, lights, self-repair. |
| `public/index.html` | The lobby (with the AI notice) and the call screen. Just layout and colours. |

## Get it running

You need Node.js 22 or newer and an OpenAI API key (see Level 1).

```bash
cd level5-polished-call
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

Open **http://localhost:3000**, join with one language, press **Copy invite link**, open it in a second window with another language, put on headphones and talk. To call a friend on another computer, you need an `https://` link: see [Level 3](../level3-video-call/README.md#call-a-friend-on-another-computer).

## Good to know

- **Headphones**, always. Otherwise the robot's voice goes back into your microphone.
- **Cost:** each person who hears a translation runs one translator, billed per minute while it's on. Changing language mid-call doesn't start a new one. Set a monthly limit on OpenAI's billing page.
- **The history isn't saved anywhere.** Download it before you press Leave if you want to keep it. It's only what the robot heard, so it can contain mistakes.
- **Self-repair gives up after 3 tries** and shows the reason. Press **Translator** to try again.
- **13 languages to hear** (the menu), but the robot understands 70+ languages when listening.

## If something goes wrong

| You see | What to do |
|---|---|
| The **Join** button does nothing | Tick the AI notice box. |
| "…The call still works, just without translation." | The translator couldn't start. Usually the key in `.env`, credit, or model access (see Level 2's table). |
| "Reconnecting the translator…" again and again | Your internet is shaky. The video can keep working while the robot struggles. |
| The history stays empty | You both picked the same language (no robot needed), or the translator is off. |
| "Couldn't connect" | The call itself can't get through: see the TURN tips in Level 3. |

## What next?

You built the whole thing! Ideas if you want to keep going:

- **More than 2 people:** each person would run one robot per language they need to hear. It gets expensive and complicated quickly, so start with 3.
- **A real web address:** put it on a server with `https`, and add a TURN server so calls get through strict networks.
- **Sign-in and private rooms**, so strangers can't guess your room code.
