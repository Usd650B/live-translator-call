# Level 1: the text translator 🇫🇷 ⇄ 🇨🇳

Type a sentence in French or Chinese. The robot's **brain** (OpenAI) gives it back in the other language.
This is the first level of the live-translation video call app.

```
You type  ──▶  your server (server.mjs)  ──▶  OpenAI  ──▶  translation comes back
                 keeps the secret key here
```

## What's inside

| File | What it does |
|---|---|
| `translate.mjs` | **The brain.** Asks OpenAI to translate. The robot's "job description" is in here. |
| `server.mjs` | A tiny web server. It keeps your secret key safe and does the translating. |
| `public/index.html` | The web page you type into. |
| `cli.mjs` | Translate straight from the terminal, without the web page. |
| `.env.example` | A template for your secret key. |

## Get it running (about 5 minutes)

1. **Install Node.js 22 or newer** from https://nodejs.org
2. **Get an OpenAI API key** at https://platform.openai.com/api-keys (you need to add a little credit to your account).
3. **Make your secret file.** Copy `.env.example` to a new file called `.env`, then paste your key in it:
   ```
   OPENAI_API_KEY=sk-...your key...
   ```
   Never share this file or put it on GitHub. `.gitignore` already keeps it out.
4. **Install and start:**
   ```bash
   npm install
   ```
   ```bash
   npm start
   ```
5. Open **http://localhost:3000** and press **Translate**.

### Or translate from the terminal

```bash
npm run translate -- fr zh "Bonjour Wei ! Tu aimes le football ?"
```
```bash
npm run translate -- zh fr "我很喜欢！你呢？"
```

## Things to try (mini challenges)

- **Add a language.** In `translate.mjs`, add `es: "Spanish",` to `LANGUAGES`. Restart, and it shows up in the menus.
- **Change the robot's personality.** Edit the `instructions` text: "translate like a pirate", "use very simple words for a 7-year-old"…
- **Try another model.** Put `OPENAI_MODEL=...` in `.env`, using any current model name from OpenAI's docs.

## If something goes wrong

| You see | What to do |
|---|---|
| "No OPENAI_API_KEY found" | You haven't made the `.env` file yet (step 3). |
| "your API key is wrong" | Copy the key again, with no spaces before or after it. |
| "out of credit" | Add credit on OpenAI's billing page. |
| "doesn't know the model" | Set `OPENAI_MODEL` in `.env` to a current model name. |
| "Can't reach the server" | `npm start` stopped. Start it again. |

## Next: Level 2

Instead of typing, you **talk**, and a voice answers in the other language. That uses OpenAI's **`gpt-realtime-translate`** voice model. See [`../level2-talking-translator`](../level2-talking-translator/).
