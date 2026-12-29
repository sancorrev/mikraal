// What the group says to its families, by hand, until its web can: `pnpm -s notice:kraal` and `pnpm -s announcement:kraal`.
// Only for the local environment, with made-up texts. The files it uses are read as they are, without compiling.
import { registerHooks } from "node:module";

registerHooks({ resolve: (name, context, next) => next(name === "./totp" ? "./totp.ts" : name, context) });
globalThis.__dirname = import.meta.dirname;
const { pinAnnouncement, sendNotice } = await import("./group.ts");

const [what, ...texts] = process.argv.slice(2);
const needed = { notice: 1, announcement: 2 }[what];
if (!needed || texts.length !== needed || texts.some((text) => !text.trim())) {
  console.error('Usage: pnpm -s notice:kraal "text"   or   pnpm -s announcement:kraal "title" "text"');
  process.exit(2);
}
if (what === "notice") await sendNotice(texts[0]);
else await pinAnnouncement(texts[0], texts[1]);
console.log("Sent to the families of Tropa, in Brezo 214.");
