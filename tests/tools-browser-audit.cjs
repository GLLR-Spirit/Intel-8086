"use strict";
const { chromium } = require("playwright");
const assert = require("node:assert/strict");

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));

  await page.goto("http://127.0.0.1:4173/?audit=1", { waitUntil: "networkidle" });
  await page.locator('[data-view="tools"]').click();

  const segment = page.locator("#addressSegment");
  const offset = page.locator("#addressOffset");
  const physical = page.locator("#physicalAddress");
  await segment.fill("1234");
  await offset.fill("0010");
  assert.equal((await physical.textContent()).trim(), "12350h",
    "1234:0010 must resolve to physical address 12350h in the browser.");

  await segment.fill("FFFF");
  await offset.fill("FFFF");
  assert.equal((await physical.textContent()).trim(), "0FFEFh",
    "FFFF:FFFF must wrap to the 20-bit physical address 0FFEFh.");

  await segment.fill("GGGG");
  assert.equal((await physical.textContent()).trim(), "—",
    "Invalid hexadecimal segment input must be rejected.");

  const asciiRows = page.locator("#asciiRows tr");
  assert.equal(await asciiRows.count(), 128,
    "The ASCII table must initially render all 128 standard codes.");

  const asciiSearch = page.locator("#asciiSearch");
  await asciiSearch.fill("41h");
  assert.equal(await asciiRows.count(), 1,
    "Hexadecimal ASCII lookup must return exactly one row.");
  assert.match(await asciiRows.first().innerText(), /41h[\s\S]*A/,
    "ASCII code 41h must resolve to the printable character A.");

  await asciiSearch.fill("LF");
  assert.equal(await asciiRows.count(), 1,
    "Control-name lookup must return exactly one row.");
  assert.match(await asciiRows.first().innerText(), /Saut de ligne/,
    "LF must be described as line feed.");

  await asciiSearch.fill("<img src=x onerror=alert(1)>");
  assert.equal(await asciiRows.count(), 1,
    "An unmatched search string must not create table rows.");
  assert.equal(await page.locator("#asciiRows img").count(), 0,
    "Search input must not be interpreted as HTML.");

  assert.deepEqual(errors, [], "Tools interactions must not produce browser errors.");
  await browser.close();
  console.log("Tools browser audit: PASS — 20-bit address calculation and wrap, invalid input, 128 ASCII rows, hexadecimal/control-name search, and HTML-injection resistance.");
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
