// Interaction checks on the built export (dist/), in Chromium.
//   node tests/e2e.mjs live   reads the real contracts through the public RPC, read only
//   node tests/e2e.mjs wallet connects a test wallet that never signs: networks, failed reads, small screens
//   node tests/e2e.mjs fork   signs claims, an anchor and an exit against a local Anvil fork of Sepolia
// Needs `npx playwright install chromium`; `fork` also needs Foundry's `anvil` on PATH.
// Screenshots go to E2E_SHOTS when it is set.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright";

const mode = process.argv[2] ?? "live";
const HOLDER = "0x293a101C65A367263141E0F354f1c6fCD190CEf3";
const LISTED_ORG = "0xf18209ab71d638adc779d15267d01255d7afaa20";
const PUBLIC_RPC = "https://ethereum-sepolia-rpc.publicnode.com";
const SHOTS = process.env.E2E_SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png" };
const server = createServer(async (request, response) => {
  // Served under a subpath, as an IPFS gateway does, so an absolute asset URL would 404.
  const path = new URL(request.url, "http://x").pathname.replace(/^\/preview\/?/, "") || "index.html";
  try {
    const body = await readFile(join("dist", normalize(path)));
    response.writeHead(200, { "content-type": TYPES[extname(path)] ?? "application/octet-stream" }).end(body);
  } catch { response.writeHead(404).end(); }
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const URL_ = `http://127.0.0.1:${server.address().port}/preview/`;

const proxy = process.env.HTTPS_PROXY;
const browser = await chromium.launch(proxy ? { proxy: { server: proxy, bypass: "127.0.0.1" } } : {});
let anvil;
let failed = 0;
const step = async (name, work) => {
  try { await work(); console.log(`ok    ${name}`); }
  catch (error) { failed++; console.log(`FAIL  ${name}\n      ${String(error.message).split("\n").slice(0, 6).join("\n      ")}`); }
};
const shot = (page, name, options = {}) => SHOTS && page.screenshot({ path: join(SHOTS, `${name}.png`), ...options });
const text = (page, id) => page.getByTestId(id).innerText();
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

function watch(page) {
  const seen = { hosts: new Set(), problems: [] };
  page.on("request", (request) => { const url = new URL(request.url()); if (url.protocol.startsWith("http")) seen.hosts.add(url.host); });
  page.on("console", (message) => { if (message.type() === "error") seen.problems.push(message.text()); });
  page.on("pageerror", (error) => seen.problems.push(error.message));
  return seen;
}

/** Announces one EIP-6963 wallet in the page; the context's __wallet binding answers its requests. */
async function announceWallet(context) {
  await context.addInitScript(() => {
    const listeners = {};
    const provider = {
      async request(args) {
        const reply = await window.__wallet({ method: args.method, params: args.params ?? [] });
        if (reply.error) throw Object.assign(new Error(reply.error.message), { code: reply.error.code, data: reply.error.data });
        if (reply.chain) (listeners.chainChanged ?? []).forEach((listener) => listener(reply.chain));
        return reply.result;
      },
      on(event, listener) { (listeners[event] ??= []).push(listener); },
      removeListener(event, listener) { listeners[event] = (listeners[event] ?? []).filter((item) => item !== listener); },
    };
    const icon = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1 1'%3E%3Cpath fill='%23080' d='M0 0h1v1H0z'/%3E%3C/svg%3E";
    const detail = Object.freeze({ info: { uuid: "0d1f3a52-0000-4000-8000-000000000001", name: "Test Wallet", rdns: "test.wallet", icon }, provider });
    const announce = () => window.dispatchEvent(new CustomEvent("eip6963:announceProvider", { detail }));
    window.addEventListener("eip6963:requestProvider", announce);
    announce();
  });
}

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1";

/** Each step gets its own visitor: a fresh context, and a wallet that connects and switches but never signs. */
async function wallets() {
  const visit = async (options, work) => {
    const { chainId = "0xaa36a7", width = 390, announce = true, userAgent } = options;
    const context = await browser.newContext({ viewport: { width, height: 844 }, userAgent });
    const wallet = { chainId, declineSwitch: false, declineConnect: false, readsFail: false };
    if (announce) {
      await context.exposeBinding("__wallet", (_source, { method, params }) => {
        if (method === "eth_requestAccounts" && wallet.declineConnect) return { error: { code: 4001, message: "User rejected the request." } };
        if (method === "eth_requestAccounts" || method === "eth_accounts") return { result: [HOLDER] };
        if (method === "eth_chainId") return { result: wallet.chainId };
        if (method === "wallet_switchEthereumChain") {
          if (wallet.declineSwitch) return { error: { code: 4001, message: "User rejected the request." } };
          wallet.chainId = params[0].chainId;
          return { result: null, chain: wallet.chainId };
        }
        return { error: { code: 4200, message: "Unsupported" } }; // reads fall back to the public RPC
      });
      await announceWallet(context);
    }
    await context.route(`${PUBLIC_RPC}/**`, (route) => {
      if (!wallet.readsFail) return route.continue();
      const { id } = JSON.parse(route.request().postData());
      return route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ jsonrpc: "2.0", id, error: { code: -32000, message: "unavailable" } }) });
    });
    const page = await context.newPage();
    page.setDefaultTimeout(20_000);
    try { await page.goto(URL_); await work(page, wallet); } finally { await context.close(); }
  };
  const connect = async (page) => {
    await page.getByRole("button", { name: "Connect to claim" }).click();
    await page.getByRole("button", { name: "Test Wallet" }).click();
    await page.getByRole("button", { name: "Disconnect" }).waitFor();
  };
  const claims = (page) => page.getByRole("button", { name: /^Claim (individual|organisation) seat$/ });
  const ready = (page) => page.waitForFunction(() => [...document.querySelectorAll(".pool-claim button")].filter((button) => /^Claim/.test(button.textContent)).length === 2, null, { timeout: 40_000 });
  const check = async (page, address) => {
    await page.getByLabel("Ethereum address").fill(address);
    await page.getByRole("button", { name: "Check address" }).click();
  };
  const settled = async (page, selector) => {
    // Smooth scrolling: wait for the position to hold.
    let last;
    for (let same = 0; same < 4;) {
      await page.waitForTimeout(100);
      const top = await page.locator(selector).evaluate((node) => node.getBoundingClientRect().top);
      same = top === last ? same + 1 : 0;
      last = top;
    }
    return last;
  };

  const jobs = [];
  const queue = (...job) => jobs.push(job);

  for (const width of [320, 390, 1440]) {
    queue(`opening the receipt's own check keeps the page at ${width}`, () => visit({ width, announce: false }, async (page) => {
      await page.getByText("Check it yourself").click();
      const json = page.locator("#seat pre").last();
      await json.waitFor();
      assert.equal(await overflow(page), 0);
      assert.equal(await page.evaluate(() => innerWidth), width);
      assert.ok(await json.evaluate((node) => node.scrollWidth > node.clientWidth), "the JSON scrolls inside its own box");
      await json.scrollIntoViewIfNeeded();
      await shot(page, `receipt-open-${width}`);
    }));
  }
  for (const width of [320, 390]) {
    queue(`the wrong network fits at ${width}, and a declined switch says what to do`, () => visit({ width, chainId: "0x1" }, async (page, wallet) => {
      await connect(page);
      await page.getByText("(resolves to the on-chain root)").nth(1).waitFor();
      await page.locator("#claim").getByRole("button", { name: "Switch to Sepolia" }).waitFor();
      assert.equal(await overflow(page), 0);
      wallet.declineSwitch = true;
      for (const [where, name] of [[".bar", "header"], ["#claim", "claim"]]) {
        await page.locator(where).getByRole("button", { name: "Switch to Sepolia" }).click();
        const message = page.locator(where).getByText("The wallet did not switch. Choose Sepolia in the wallet.");
        await message.waitFor();
        const [text, button] = [await message.boundingBox(), await page.locator(where).getByRole("button", { name: "Switch to Sepolia" }).boundingBox()];
        assert.ok(text.height > 14 && text.width > 100, `the ${name} message is ${text.width}×${text.height}`);
        assert.ok(text.y >= button.y + button.height, "the message is below the control");
        assert.equal(await overflow(page), 0);
        await shot(page, `switch-declined-${name}-${width}`);
      }
      wallet.declineSwitch = false;
      await page.locator("#claim").getByRole("button", { name: "Switch to Sepolia" }).click();
      await ready(page);
    }));
  }
  for (const width of [320, 390]) {
    queue(`headings land below the connected header at ${width}`, () => visit({ width }, async (page) => {
      await connect(page);
      await page.getByRole("link", { name: "Claim a seat" }).click();
      const bar = () => page.locator(".bar").evaluate((node) => node.getBoundingClientRect().bottom);
      assert.ok(await settled(page, "#claim-title") >= await bar(), "claim title");
      await shot(page, `claim-heading-${width}`);
      await page.locator(".foot").getByRole("link", { name: "Seat record" }).click();
      assert.ok(await settled(page, "#seat-title") >= await bar(), "seat title");
    }));
  }
  queue("editing or refusing an address withdraws the previous result", () => visit({}, async (page) => {
    await connect(page);
    await ready(page);
    await page.getByLabel("Ethereum address").fill("0x12");
    assert.equal(await claims(page).count(), 0);
    await check(page, "0x1234");
    await page.getByText("Enter 0x followed by 40 hexadecimal digits (0–9, a–f).").waitFor();
    await page.getByText("Check the address to see its claims.").waitFor();
    assert.equal(await claims(page).count(), 0);
    assert.equal(await page.getByText("On both lists").count(), 0);
    await shot(page, "claim-unchecked-390");
    await page.getByRole("button", { name: "Show my wallet" }).click();
    assert.equal(await page.getByLabel("Ethereum address").inputValue(), HOLDER);
    assert.equal(await claims(page).count(), 2);
  }));
  queue("a failed refresh withdraws claims and holder actions until a read succeeds", () => visit({}, async (page, wallet) => {
    await connect(page);
    await ready(page);
    const anchor = page.getByRole("button", { name: "Anchor pointer" });
    const exit = page.locator(".exit-row button");
    await anchor.waitFor();
    wallet.readsFail = true;
    await page.getByRole("button", { name: "Refresh", exact: true }).click();
    await page.getByText("Unable to read claim status.").waitFor({ timeout: 60_000 });
    assert.equal(await page.getByText("Ready to claim").count(), 0);
    assert.equal(await page.getByText("Status unknown").count(), 2);
    assert.equal(await claims(page).count(), 0);
    await page.locator("#seat").getByRole("alert").waitFor({ timeout: 60_000 });
    await page.locator("#seat").getByText("Last loaded seat record").waitFor();
    assert.ok(await anchor.isDisabled() && await exit.isDisabled());
    await page.locator("#seat").getByRole("alert").scrollIntoViewIfNeeded();
    await shot(page, "seat-stale-390");
    wallet.readsFail = false;
    await page.locator("#seat").getByRole("alert").getByRole("button").click();
    await page.waitForFunction(() => !document.querySelector("#seat [role=alert]"), null, { timeout: 40_000 });
    assert.ok(await anchor.isEnabled() && await exit.isEnabled());
    await page.locator("#claim").getByRole("button", { name: "Try again" }).click();
    await ready(page);
  }));
  queue("a phone lists a wallet that announces itself", () => visit({ userAgent: IPHONE }, async (page) => {
    await page.getByRole("button", { name: "Connect to claim" }).click();
    assert.equal(await page.getByRole("button", { name: "Test Wallet" }).count(), 1);
    assert.equal(await page.getByRole("link", { name: /^Open in/ }).count(), 0);
    await page.getByRole("button", { name: "Test Wallet" }).click();
    await ready(page);
  }));
  queue("each synthetic entry is named as one, and the Zeroth holder is not", () => visit({ announce: false }, async (page) => {
    await page.getByText("Addresses on the Sepolia test lists").click();
    const rows = page.locator(".listed-row");
    assert.equal(await rows.count(), 7);
    for (let index = 0; index < 7; index++) {
      await rows.nth(index).click();
      const holder = /Zeroth holder/.test(await rows.nth(index).innerText());
      await page.locator(".pool-claim-head").getByText(holder ? "Ready to claim" : "Proof verified").first().waitFor();
      assert.equal(await page.getByText("Test address only. The proof is valid, but this wallet has no published key.").count(), holder ? 0 : 1);
      assert.equal(await page.getByRole("button", { name: "Connect this wallet to claim" }).count(), holder ? 1 : 0);
    }
    await page.locator(".result").first().scrollIntoViewIfNeeded();
    await shot(page, "synthetic-390");
  }));
  queue("a cancelled Connect to claim does not move a later seat connection", () => visit({}, async (page, wallet) => {
    wallet.declineConnect = true;
    await page.getByRole("button", { name: "Connect to claim" }).click();
    await page.getByRole("button", { name: "Test Wallet" }).click();
    await page.getByText("The wallet declined the connection.").waitFor();
    await page.getByRole("button", { name: "Close" }).click();
    wallet.declineConnect = false;
    await page.locator(".foot").getByRole("link", { name: "Seat record" }).click();
    await page.getByRole("button", { name: "Connect holder wallet" }).click();
    await page.getByRole("button", { name: "Test Wallet" }).click();
    await page.getByRole("button", { name: "Disconnect" }).waitFor();
    await ready(page);
    const top = await settled(page, "#seat-title");
    assert.ok(top >= 0 && top < 844, `#seat-title is at ${top}`);
  }));
  queue("Connect to claim still arrives at the claim form", () => visit({}, async (page) => {
    await connect(page);
    const top = await settled(page, "#claim-title");
    assert.ok(top >= 0 && top < 300, `#claim-title is at ${top}`);
  }));
  queue("Show my wallet is there for any other address, listed or not", () => visit({}, async (page) => {
    await connect(page);
    await ready(page);
    for (const other of [LISTED_ORG, "0x0000000000000000000000000000000000000001"]) {
      await check(page, other);
      const back = page.getByRole("button", { name: "Show my wallet" });
      assert.equal(await back.count(), 1);
      assert.ok(await page.locator("#claim").getByText(/onnected as 0x293a/).isVisible());
      await shot(page, `other-address-${other.slice(-4)}-390`);
      await back.click();
      assert.equal(await claims(page).count(), 2);
    }
  }));

  // Every step has its own context, so a few can run side by side.
  const worker = async () => { for (let job; (job = jobs.shift());) await step(...job); };
  await Promise.all(Array.from({ length: 4 }, worker));
}

async function live() {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const seen = watch(page);
  await page.goto(URL_);
  await step("live counts load from both contracts", async () => {
    await page.getByTestId("issued").filter({ hasNotText: "–" }).waitFor({ timeout: 30_000 });
    assert.match(await text(page, "pool-zeroth"), /^60 \/ 60$/);
    assert.match(await text(page, "pool-individuals"), /^[\d,]+ \/ 1,470$/);
    assert.match(await text(page, "pool-organisations"), /^[\d,]+ \/ 1,470$/);
    console.log(`      issued ${await text(page, "issued")}, exited ${await text(page, "exited")}, supply ${await text(page, "supply")}`);
  });
  await step("every reconciliation check and both roots pass", async () => {
    assert.equal(await page.locator("#live .mark-ok").count(), 7);
    assert.equal(await page.locator("#live .mark-bad").count(), 0);
  });
  await step("an invalid address is refused with focus on the field", async () => {
    await page.getByLabel("Ethereum address").fill("0x1234");
    await page.getByRole("button", { name: "Check address" }).click();
    await page.getByText("Enter 0x followed by 40 hexadecimal digits").waitFor();
    assert.equal(await page.evaluate(() => document.activeElement.id), "address");
  });
  await step("the holder address matches both lists and its proofs resolve to the live roots", async () => {
    await page.getByLabel("Ethereum address").fill(HOLDER.toLowerCase());
    await page.keyboard.press("Enter");
    await page.getByText("On both lists").waitFor();
    assert.equal(await page.getByText("(resolves to the on-chain root)").count(), 2);
    await page.locator("#held option").first().waitFor({ state: "attached" });
  });
  await step("a listed organisation wallet matches one list only", async () => {
    await page.getByRole("button", { name: `${LISTED_ORG.slice(0, 6)}` }).click();
    await page.getByText("On the organisations list: one claim.").waitFor();
  });
  await step("an unlisted address is told it cannot claim", async () => {
    await page.getByLabel("Ethereum address").fill("0x000000000000000000000000000000000000bEEF");
    await page.keyboard.press("Enter");
    await page.getByText("on neither Sepolia test list").waitFor();
  });
  await step("a seat number out of range is refused, a valid one renders its on-chain SVG", async () => {
    await page.getByLabel(/^Seat number/).fill("9999");
    await page.getByRole("button", { name: "Open seat" }).click();
    await page.getByText("Enter a seat number from 1 to").waitFor();
    await page.getByLabel(/^Seat number/).fill("7");
    await page.getByRole("button", { name: "Open seat" }).click();
    const art = page.getByAltText("On-chain badge for seat 7, Zeroth pool");
    await art.waitFor({ timeout: 20_000 });
    assert.ok(await art.evaluate((image) => image.complete && image.naturalWidth > 0));
  });
  await step("no third-party host is contacted and the console is clean", () => {
    assert.deepEqual([...seen.hosts].sort(), [new URL(URL_).host, new URL(PUBLIC_RPC).host].sort());
    assert.deepEqual(seen.problems, []);
  });
  for (const width of [320, 390, 768, 832, 1024, 1440]) {
    await step(`no horizontal scroll at ${width}`, async () => {
      await page.setViewportSize({ width, height: width < 700 ? 844 : 1000 });
      assert.equal(await overflow(page), 0);
      await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
      await shot(page, `live-${width}-first`);
      if (width === 390 || width === 1440) await shot(page, `live-${width}-full`, { fullPage: true });
    });
  }
  await page.close();

  await step("a failed read says so, and Refresh recovers", async () => {
    const offline = await browser.newPage({ viewport: { width: 390, height: 844 } });
    let down = true;
    await offline.route(`${PUBLIC_RPC}/**`, (route) => (down ? route.abort() : route.continue()));
    await offline.goto(URL_);
    await offline.getByText("Unable to reach Sepolia").waitFor({ timeout: 30_000 });
    await shot(offline, "offline-390", { fullPage: true });
    down = false;
    await offline.getByRole("button", { name: "Refresh" }).click();
    await offline.getByTestId("issued").filter({ hasNotText: "–" }).waitFor({ timeout: 30_000 });
    await offline.close();
  });
  await step("a phone is offered each wallet's own browser", async () => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: IPHONE });
    const phone = await context.newPage();
    await phone.goto(URL_);
    await phone.getByRole("button", { name: "Connect to claim" }).click();
    for (const name of ["MetaMask", "Coinbase Wallet", "Rabby", "Phantom"]) await phone.getByRole("link", { name: `Open in ${name}` }).waitFor();
    await phone.getByRole("button", { name: "Coinbase Smart Wallet" }).waitFor();
    await shot(phone, "sheet-phone");
    await context.close();
  });
}

async function fork() {
  const PORT = 8547;
  anvil = spawn("anvil", ["--fork-url", PUBLIC_RPC, "--port", String(PORT), "--auto-impersonate", "--silent"], { stdio: "inherit" });
  const rpc = async (method, params = []) => {
    const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method, params });
    return (await fetch(`http://127.0.0.1:${PORT}`, { method: "POST", headers: { "content-type": "application/json" }, body })).json();
  };
  for (let tries = 0; ; tries++) {
    if (await rpc("eth_chainId").catch(() => null)) break;
    if (tries > 100) throw new Error("anvil did not start");
    await new Promise((done) => setTimeout(done, 200));
  }
  await rpc("anvil_setBalance", [HOLDER, "0x56bc75e2d63100000"]);

  // An EIP-6963 test wallet that starts on mainnet and signs by impersonation on the fork.
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const wallet = { chainId: "0x1", rejectNext: false, sent: [] };
  await context.exposeBinding("__wallet", async (_source, { method, params }) => {
    if (method === "eth_requestAccounts" || method === "eth_accounts") return { result: [HOLDER] };
    if (method === "eth_chainId") return { result: wallet.chainId };
    if (method === "wallet_switchEthereumChain") { wallet.chainId = params[0].chainId; return { result: null, chain: wallet.chainId }; }
    if (method === "wallet_requestPermissions" || method === "wallet_revokePermissions") return { error: { code: 4200, message: "Unsupported" } };
    if (method === "eth_sendTransaction") {
      if (wallet.rejectNext) { wallet.rejectNext = false; return { error: { code: 4001, message: "User rejected the request." } }; }
      wallet.sent.push(params[0]);
    }
    return rpc(method, params);
  });
  await announceWallet(context);
  await context.route(`${PUBLIC_RPC}/**`, async (route) => {
    const reply = await fetch(`http://127.0.0.1:${PORT}`, { method: "POST", headers: { "content-type": "application/json" }, body: route.request().postData() });
    await route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: await reply.text() });
  });
  const page = await context.newPage();
  const seen = watch(page);
  await page.goto(URL_);
  await page.getByTestId("issued").filter({ hasNotText: "–" }).waitFor({ timeout: 40_000 });
  const start = Number(await text(page, "issued"));
  const individual = page.getByTestId("claim-individual");
  const organisation = page.getByTestId("claim-organisation");

  await step("the sheet opens by keyboard, closes on Escape and returns focus", async () => {
    const trigger = page.getByRole("button", { name: "Connect to claim" });
    await trigger.focus();
    await page.keyboard.press("Enter");
    await page.getByRole("button", { name: "Test Wallet" }).waitFor();
    assert.equal(await page.getByRole("button", { name: "Browser wallet" }).count(), 0);
    await shot(page, "sheet-desktop");
    await page.keyboard.press("Escape");
    assert.equal(await page.locator("dialog[open]").count(), 0);
    assert.equal(await page.evaluate(() => document.activeElement.textContent), "Connect to claim");
  });
  await step("connecting on the wrong network offers Switch to Sepolia and no claim", async () => {
    await page.getByRole("button", { name: "Connect to claim" }).click();
    await page.getByRole("button", { name: "Test Wallet" }).click();
    await page.getByText("On both lists").waitFor();
    assert.equal(await page.getByRole("button", { name: /^Claim \w+ seat$/ }).count(), 0);
    await page.locator("#claim").getByRole("button", { name: "Switch to Sepolia" }).click();
    await individual.getByRole("button", { name: "Claim individual seat" }).waitFor();
    await page.getByText("read through your wallet").waitFor({ timeout: 40_000 });
  });
  await step("declining in the wallet leaves the claim available", async () => {
    wallet.rejectNext = true;
    await individual.getByRole("button", { name: "Claim individual seat" }).click();
    await individual.getByText("Declined in your wallet. Nothing was sent.").waitFor();
    assert.equal(wallet.sent.length, 0);
    assert.ok(await individual.getByRole("button", { name: "Claim individual seat" }).isEnabled());
  });
  await step("claimIndividual issues the next seat and the counts follow", async () => {
    await individual.getByRole("button", { name: "Claim individual seat" }).click();
    await individual.getByText(`You hold seat ${start + 1}.`).waitFor({ timeout: 40_000 });
    await individual.getByText("Already claimed").waitFor({ timeout: 20_000 });
    await page.getByAltText(`On-chain badge for seat ${start + 1}, Individual pool`).waitFor({ timeout: 20_000 });
    await page.getByTestId("issued").filter({ hasText: String(start + 1) }).waitFor({ timeout: 20_000 });
  });
  await step("claimOrg issues a second seat from the other pool", async () => {
    await organisation.getByRole("button", { name: "Claim organisation seat" }).click();
    await organisation.getByText(`You hold seat ${start + 2}.`).waitFor({ timeout: 40_000 });
    await page.getByAltText(`On-chain badge for seat ${start + 2}, Organisation pool`).waitFor({ timeout: 20_000 });
    await shot(page, "claimed-1440", { fullPage: true });
  });
  await step("a 257-byte pointer is refused by bytes, before the wallet", async () => {
    const sent = wallet.sent.length;
    await page.getByLabel("Pointer", { exact: true }).fill(`ein:${"é".repeat(126)}x`);
    await page.getByRole("button", { name: "Anchor pointer" }).click();
    await page.getByText("Shorten the pointer by 1 byte.").waitFor();
    assert.equal(wallet.sent.length, sent);
  });
  await step("anchorPointer appends to the history and changes the receipt", async () => {
    const before = await text(page, "record-hash");
    await page.getByLabel("Pointer", { exact: true }).fill("did:plc:homecoming-test");
    await page.getByRole("button", { name: "Anchor pointer" }).click();
    await page.getByText(`Pointer anchored to seat ${start + 2}.`).waitFor({ timeout: 40_000 });
    await page.locator(".pointers").getByText("did:plc:homecoming-test").waitFor({ timeout: 20_000 });
    await page.waitForFunction((old) => document.querySelector("[data-testid=record-hash]")?.textContent !== old, before);
  });
  await step("the downloaded record hashes to the SHA-256 on screen", async () => {
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download seat record" }).click()]);
    const file = readFileSync(await download.path());
    assert.equal(download.suggestedFilename(), `dat-seat-${start + 2}.json`);
    assert.equal(createHash("sha256").update(file).digest("hex"), await text(page, "record-hash"));
    const svg = Buffer.from(JSON.parse(JSON.parse(file).tokenURI.slice("data:application/json;utf8,".length)).image.split(",")[1], "base64");
    assert.equal(createHash("sha256").update(svg).digest("hex"), await text(page, "svg-hash"));
  });
  await step("a reload reconnects the same wallet without a prompt", async () => {
    await page.reload();
    await page.getByRole("button", { name: "Disconnect" }).waitFor({ timeout: 20_000 });
    await page.getByAltText(`On-chain badge for seat ${start + 2}, Organisation pool`).waitFor({ timeout: 40_000 });
  });
  await step("exitSeat asks first, then burns and reconciles", async () => {
    const sent = wallet.sent.length;
    await page.locator(".exit-row").getByRole("button", { name: `Exit seat ${start + 2}` }).click();
    assert.ok((await page.getByRole("dialog").boundingBox()).width <= 420);
    await shot(page, "exit-dialog");
    await page.getByRole("button", { name: "Keep seat" }).click();
    assert.equal(wallet.sent.length, sent);
    await page.locator(".exit-row").getByRole("button", { name: `Exit seat ${start + 2}` }).click();
    await page.getByRole("dialog").getByRole("button", { name: `Exit seat ${start + 2}` }).click();
    // The seat stays in view after the burn, with its history.
    await page.getByText(`Seat ${start + 2} has exited.`).first().waitFor({ timeout: 40_000 });
    await page.getByTestId("exited").filter({ hasText: "1" }).waitFor({ timeout: 20_000 });
    assert.equal(Number(await text(page, "issued")), start + 2);
    assert.equal(Number(await text(page, "supply")), start + 1);
    assert.equal(await page.locator("#live .mark-ok").count(), 7);
    await page.waitForTimeout(500);
    await shot(page, "exited-1440", { fullPage: true });
  });
  await step("the wallet sent exactly four zero-value calls to the two contracts", () => {
    assert.equal(wallet.sent.length, 4);
    for (const call of wallet.sent) assert.equal(BigInt(call.value ?? 0), 0n);
    assert.deepEqual([...new Set(wallet.sent.map((call) => call.to.toLowerCase()))], ["0xab2789d551986cad3598e6080b1c16090db508a2", "0x86125d729a6a56c5ccfd56f58581ee9368f4da4a"]);
  });
  await step("connected layout fits at 320 and 390", async () => {
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 844 });
      assert.equal(await overflow(page), 0);
      await shot(page, `connected-${width}`, { fullPage: true });
    }
  });
  await step("disconnect returns to the connect state, console clean", async () => {
    await page.getByRole("button", { name: "Disconnect" }).click();
    await page.getByRole("button", { name: "Connect to claim" }).waitFor();
    assert.deepEqual(seen.problems, []);
  });
}

try { await { live, wallet: wallets, fork }[mode](); }
catch (error) { failed++; console.log(`FAIL  ${error.message}`); }
finally {
  await browser.close();
  anvil?.kill();
  server.close();
}
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
