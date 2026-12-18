// The "key keeper": asks OpenAI for a short-lived pass (a client secret)
// that lets ONE browser open ONE live translation session.
// Your real API key never leaves this server.

import OpenAI from "openai";

// The 13 languages the translator can SPEAK. It can LISTEN to 70+ languages
// and works out by itself which one you are speaking.
export const LANGUAGES = {
  zh: "Chinese (中文)",
  fr: "French (Français)",
  en: "English",
  es: "Spanish (Español)",
  pt: "Portuguese (Português)",
  de: "German (Deutsch)",
  it: "Italian (Italiano)",
  ru: "Russian (Русский)",
  ja: "Japanese (日本語)",
  ko: "Korean (한국어)",
  hi: "Hindi (हिन्दी)",
  id: "Indonesian (Bahasa Indonesia)",
  vi: "Vietnamese (Tiếng Việt)",
};

const MODEL = process.env.OPENAI_TRANSLATION_MODEL || "gpt-realtime-translate";
const TRANSCRIPTION_MODEL = process.env.OPENAI_TRANSCRIPTION_MODEL || "gpt-realtime-whisper";

// A mistake the user can fix (wrong key, no credit...). We show these messages as-is.
export class FriendlyError extends Error {}

let client;
function getClient() {
  if (!process.env.OPENAI_API_KEY) {
    throw new FriendlyError("No OPENAI_API_KEY found. Copy .env.example to .env and put your key in it.");
  }
  return (client ??= new OpenAI());
}

export async function createTranslationPass(language) {
  if (!LANGUAGES[language]) throw new FriendlyError("Pick a language from the list.");

  try {
    const secret = await getClient().realtime.translations.clientSecrets.create({
      session: {
        model: MODEL,
        audio: {
          input: {
            // Also write down what the speaker said, in their own language (for subtitles).
            transcription: { model: TRANSCRIPTION_MODEL },
            // "near_field" = a mic close to your mouth, like a headset or laptop.
            noise_reduction: { type: "near_field" },
          },
          output: { language },
        },
      },
      // The pass only needs to live long enough to start the session.
      expires_after: { anchor: "created_at", seconds: 60 },
    });
    return { client_secret: secret.value, expires_at: secret.expires_at, language };
  } catch (err) {
    if (err instanceof FriendlyError) throw err;
    if (err.status === 401) throw new FriendlyError("OpenAI says your API key is wrong. Check the key in your .env file.");
    if (err.status === 429) throw new FriendlyError("OpenAI says slow down, or your account is out of credit. Check your billing page.");
    if (err.status === 403 || err.status === 404) {
      throw new FriendlyError(`Your OpenAI account can't use "${MODEL}" yet (${err.status}). Check the model page on the OpenAI platform.`);
    }
    if (err.status) throw new FriendlyError(`OpenAI had a problem (${err.status}): ${err.message}`);
    throw new FriendlyError("Can't reach OpenAI. Check your internet connection.");
  }
}
