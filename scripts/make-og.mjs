// Redraws public/og.png (1200 x 630) from the site's own tokens. Run: node scripts/make-og.mjs
import { chromium } from "playwright";

const cells = Array.from({ length: 100 }, (_, x) => Array.from({ length: 30 }, (_, y) => {
  const fill = x < 49 ? "#bcc6e8" : x < 51 ? "#141414" : "#ebc3b3";
  return `<rect x="${x * 10 + 1}" y="${y * 10 + 1}" width="8" height="8" fill="${fill}"/>`;
}).join("")).join("");
const html = `<style>
  body{margin:0;width:1200px;height:630px;background:#eceadf;color:#141414;box-sizing:border-box;padding:60px 70px 68px;display:flex;flex-direction:column;justify-content:space-between}
  h1{margin:0;font:700 84px/1 Georgia,"DejaVu Serif",serif;letter-spacing:-.02em} em{color:#c84b24}
  p{margin:18px 0 0;font:400 30px/1.3 "DejaVu Sans",Arial,sans-serif}
  svg{display:block;width:1056px;border:2px solid #141414;box-shadow:8px 8px 0 #141414;background:#f7f5ee}
</style><div><h1>Come home. <em>Take your seat.</em></h1><p>Sovereign D@ Homecoming. 3,000 soulbound seats, on Sepolia.</p></div>
<svg viewBox="-12 -12 1024 324">${cells}</svg>`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(html);
await page.screenshot({ path: "public/og.png" });
await browser.close();
