// Run after every production deploy: node scripts/seo-sync.mjs
//
// 1. Reads the live sitemap and fetches every page.
// 2. Hashes each page's visible text (scripts, styles and tags stripped).
// 3. Pushes ONLY new or changed URLs to IndexNow (Bing, Yandex, Naver...). Pinging
//    unchanged URLs on every deploy teaches Bing to ignore our pings.
// 4. Records the real last-change date per URL in seo-state.json; the sitemap
//    reads it for <lastmod> (Bing and Google use lastmod to schedule recrawls).
//
// Flags: --all  push every sitemap URL (e.g. after a site-wide change).
// The first run only records a baseline (dates from git history) and pushes nothing.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execSync } from "node:child_process";

const HOST = "unblocked-games-76.space";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const STATE_FILE = path.join(ROOT, "seo-state.json");
const today = new Date().toISOString().slice(0, 10);
const pushAll = process.argv.includes("--all");

const keyDir = [path.join(ROOT, "public"), ROOT].find((d) => fs.existsSync(d) && fs.readdirSync(d).some((f) => /^[a-f0-9]{32}\.txt$/.test(f)));
if (!keyDir) throw new Error("IndexNow key file (<32 hex>.txt) not found in public/ or the repo root.");
const KEY = fs.readdirSync(keyDir).find((f) => /^[a-f0-9]{32}\.txt$/.test(f)).replace(".txt", "");

const visibleText = (html) =>
  html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z#0-9]+;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
const hash = (s) => crypto.createHash("sha256").update(s).digest("hex").slice(0, 16);

async function get(url) {
  for (let i = 1; i <= 3; i++) {
    try {
      const r = await fetch(url, { headers: { "user-agent": "seo-sync (+site owner)" } });
      if (r.ok) return await r.text();
      if (r.status === 404) return null;
    } catch {}
    await new Promise((res) => setTimeout(res, i * 1500));
  }
  return null;
}

async function sitemapUrls(url, seen = new Set()) {
  if (seen.has(url)) return [];
  seen.add(url);
  const xml = (await get(url)) || "";
  const locs = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, "&"));
  if (/<sitemapindex/i.test(xml)) return (await Promise.all(locs.map((l) => sitemapUrls(l, seen)))).flat();
  return locs;
}

function gitDate(url) {
  const slug = new URL(url).pathname.replace(/\/+$/, "").split("/").pop();
  try {
    const cmd = slug ? `git log -1 --format=%cs -S${JSON.stringify(slug)}` : "git log -1 --format=%cs";
    return execSync(cmd, { cwd: ROOT, stdio: ["ignore", "pipe", "ignore"] }).toString().trim() || today;
  } catch {
    return today;
  }
}

const firstRun = !fs.existsSync(STATE_FILE);
const state = firstRun ? {} : JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
const urls = [...new Set(await sitemapUrls(`https://${HOST}/sitemap.xml`))];
if (!urls.length) throw new Error("Live sitemap has no URLs.");

const changed = [];
const queue = [...urls];
await Promise.all(
  Array.from({ length: 6 }, async () => {
    while (queue.length) {
      const url = queue.shift();
      const html = await get(url);
      if (html == null) {
        console.warn("  unreachable:", url);
        continue;
      }
      const h = hash(visibleText(html));
      const prev = state[url];
      if (prev?.hash === h) continue;
      if (firstRun) {
        state[url] = { hash: h, date: gitDate(url) };
      } else {
        state[url] = { hash: h, date: today };
        changed.push(url);
      }
    }
  })
);
for (const u of Object.keys(state)) if (!urls.includes(u)) delete state[u];

const sorted = Object.fromEntries(Object.entries(state).sort(([a], [b]) => a.localeCompare(b)));
fs.writeFileSync(STATE_FILE, JSON.stringify(sorted, null, 2) + "\n");

const urlList = pushAll ? urls : changed;
let status = "skipped";
if (urlList.length) {
  for (let i = 1; i <= 3; i++) {
    const res = await fetch("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host: HOST, key: KEY, keyLocation: `https://${HOST}/${KEY}.txt`, urlList }),
    });
    status = res.status;
    if (status === 200 || status === 202) break;
    await new Promise((r) => setTimeout(r, i * 2000));
  }
}
console.log(
  `seo-sync ${HOST}: ${urls.length} URLs, ${firstRun ? "baseline recorded" : `${changed.length} changed`}, IndexNow ${urlList.length} pushed (${status})`
);
for (const u of urlList) console.log("  pushed:", u.replace(`https://${HOST}`, "") || "/");
if (!firstRun && changed.length) console.log("Commit seo-state.json; the next build writes these dates into <lastmod>.");
