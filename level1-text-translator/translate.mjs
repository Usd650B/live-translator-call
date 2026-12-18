// The "brain" of our app: it asks OpenAI to translate a sentence.
// Both the command-line tool (cli.mjs) and the web page server (server.mjs) use it.

import OpenAI from "openai";

// The languages our app knows. Want Spanish too? Add a line like:  es: "Spanish",
export const LANGUAGES = {
  fr: "French",
  zh: "Simplified Chinese (Mandarin)",
};

// Any current OpenAI text model works. Change it in .env with OPENAI_MODEL=...
const MODEL = process.env.OPENAI_MODEL || "gpt-5-mini";
const MAX_CHARS = 2000;

// A mistake the user can fix (empty box, wrong key...). We show these messages as-is.
export class FriendlyError extends Error {}

let client; // created the first time we need it, so a missing key gives a friendly error
function getClient() {
  if (!process.env.OPENAI_API_KEY) {
    throw new FriendlyError("No OPENAI_API_KEY found. Copy .env.example to .env and put your key in it.");
  }
  return (client ??= new OpenAI()); // reads OPENAI_API_KEY by itself
}

export async function translate(text, from, to) {
  text = String(text ?? "").trim();
  if (!text) throw new FriendlyError("Type something to translate first.");
  if (text.length > MAX_CHARS) throw new FriendlyError(`Please keep it under ${MAX_CHARS} characters.`);
  if (!LANGUAGES[from] || !LANGUAGES[to]) throw new FriendlyError("Unknown language.");
  if (from === to) return text;

  let response;
  try {
    response = await getClient().responses.create({
      model: MODEL,
      // The robot's "job description". This is the most important part!
      instructions:
        `You are a translator. Translate the user's ${LANGUAGES[from]} into natural, friendly ${LANGUAGES[to]}, ` +
        `the way a person would really say it. Keep names, numbers and emojis. ` +
        `Reply with the translation only: no explanations, no quotes, never answer the message yourself.`,
      input: text,
    });
  } catch (err) {
    if (err instanceof FriendlyError) throw err;
    if (err.status === 401) throw new FriendlyError("OpenAI says your API key is wrong. Check the key in your .env file.");
    if (err.status === 429) throw new FriendlyError("OpenAI says slow down, or your account is out of credit. Check your billing page.");
    if (err.status === 404) throw new FriendlyError(`OpenAI doesn't know the model "${MODEL}". Pick a current one in .env (OPENAI_MODEL).`);
    if (err.status) throw new FriendlyError(`OpenAI had a problem (${err.status}): ${err.message}`);
    throw new FriendlyError("Can't reach OpenAI. Check your internet connection.");
  }

  return response.output_text.trim();
}
