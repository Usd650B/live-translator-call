// Translate from the terminal.
//   npm run translate -- fr zh "Bonjour Wei ! Tu aimes le football ?"
//   npm run translate -- zh fr "我很喜欢！你呢？"

import { translate, LANGUAGES } from "./translate.mjs";

const [from, to, ...words] = process.argv.slice(2);
const codes = Object.keys(LANGUAGES).join(", ");

if (!from || !to || words.length === 0) {
  console.log(`Usage: npm run translate -- <from> <to> "your sentence"\nLanguages: ${codes}`);
  process.exit(1);
}

try {
  console.log(await translate(words.join(" "), from, to));
} catch (err) {
  console.error("Oops: " + err.message);
  process.exit(1);
}
