# live-translator-call

A video call where everyone speaks their own language. Marie in Paris speaks French, Wei in Beijing speaks Chinese, and a translator robot (OpenAI) listens, translates and speaks the words in the other language, about a second later.

```
Marie speaks French
   ▼  EAR     writes down her words         (speech-to-text)
   ▼  BRAIN   turns them into Chinese       (GPT)
   ▼  MOUTH   says the Chinese out loud     (text-to-speech)
   ▼  TUNNEL  sends it to Wei's screen      (the video call)
Wei hears Chinese
```

The illustrated explainer is in [`docs/explainer.html`](docs/explainer.html). Download it and open it in a browser.

## Built in 5 levels

| Level | What you build | Status |
|---|---|---|
| 1 | [Text translator](level1-text-translator/): type French or Chinese, get the other language back | ✅ Done |
| 2 | [Talking translator](level2-talking-translator/): speak into the mic, hear it in another language, live (`gpt-realtime-translate`) | ✅ Done |
| 3 | [Video call](level3-video-call/): two people, one room code, video straight between browsers (no AI, no account) | ✅ Done |
| 4 | [Translated video call](level4-translated-call/): each person hears the other in their own language, with subtitles | ✅ Done |
| 5 | [Polished call](level5-polished-call/): change language mid-call, conversation history, caption sizes, talking lights, AI notice, self-repair | ✅ Done |

## Start with Level 1

```bash
cd level1-text-translator
```
```bash
npm install
```
```bash
cp .env.example .env
```

Put your OpenAI API key in `.env`, then run:

```bash
npm start
```

Open http://localhost:3000. The [Level 1 README](level1-text-translator/README.md) has the full steps and fixes for common errors.

Level 2 works the same way: `cd level2-talking-translator`, then `npm install`, make the `.env` file, and `npm start`. See the [Level 2 README](level2-talking-translator/README.md).

Level 3 needs no OpenAI key: `cd level3-video-call`, then `npm install` and `npm start`. See the [Level 3 README](level3-video-call/README.md).

Level 4 is the first full app: `cd level4-translated-call`, then `npm install`, make the `.env` file with your OpenAI key, and `npm start`. See the [Level 4 README](level4-translated-call/README.md).

**Level 5 is the one to use for real calls:** `cd level5-polished-call`, then the same steps. See the [Level 5 README](level5-polished-call/README.md).

## Keep your key secret

Your OpenAI key goes only in a `.env` file. `.gitignore` keeps it out of GitHub. Never paste it into code or into a web page.
