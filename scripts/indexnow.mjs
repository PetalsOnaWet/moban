// Submit every URL in the live sitemap to IndexNow (Bing, Yandex and other participants).
// Run after a production deploy: node scripts/indexnow.mjs
import fs from "node:fs";
import path from "node:path";

const host = "unblocked-games-76.space";
const publicDir = path.join(path.dirname(new URL(import.meta.url).pathname), "../public");
const keyFile = fs.readdirSync(publicDir).find((f) => /^[a-f0-9]{32}\.txt$/.test(f));
if (!keyFile) throw new Error("IndexNow key file not found in public/.");
const key = keyFile.replace(".txt", "");

const sitemap = await (await fetch(`https://${host}/sitemap.xml`)).text();
const urlList = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);

let status = 0;
for (let attempt = 1; attempt <= 3; attempt++) {
  const res = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host, key, keyLocation: `https://${host}/${key}.txt`, urlList }),
  });
  status = res.status;
  if (status === 200 || status === 202) break;
  await new Promise((r) => setTimeout(r, attempt * 2000));
}
console.log(`IndexNow ${new Date().toISOString()} urls=${urlList.length} status=${status}`);
if (status !== 200 && status !== 202) process.exit(1);
