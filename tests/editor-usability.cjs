"use strict";
const { chromium } = require("playwright");
const assert = require("node:assert/strict");

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("http://127.0.0.1:4173/?audit=1", { waitUntil: "networkidle" });
  await page.locator('[data-view="editor"]').click();

  const editor = page.locator("#code");
  assert.ok(await editor.inputValue(), "The editor must open with a usable starter program.");
  assert.equal(await page.locator("#editorGutter").textContent(), "1\n2\n3\n4\n5",
    "Line-number gutter must reflect the initial five-line program.");

  await editor.fill("MOV AX, 5\nMOV BX, 3\nADD AX, BX\nHLT");
  assert.match(await page.locator("#editorMetrics").textContent(), /4 ligne\(s\)/,
    "Live editor metrics must count source lines.");
  assert.equal(await page.locator("#editorGutter").textContent(), "1\n2\n3\n4",
    "Line numbers must update after edits.");
  assert.equal(await page.evaluate(() => localStorage.getItem("i86-code")),
    "MOV AX, 5\nMOV BX, 3\nADD AX, BX\nHLT",
    "Editor changes must be auto-saved locally.");

  await editor.fill("MOV AX, 1\nHLT");
  await editor.press("Control+Home");
  await editor.press("End");
  await editor.press("Tab");
  assert.equal(await editor.inputValue(), "MOV AX, 1    \nHLT",
    "Tab must insert four spaces instead of moving focus.");

  await editor.fill("DEBUT:");
  await editor.press("End");
  await editor.press("Enter");
  assert.equal(await editor.inputValue(), "DEBUT:\n    ",
    "Enter after a label must create an indented instruction line.");

  await editor.fill("MOV AX, 5\nMOV BX, 3\nADD AX, BX\nHLT");
  await editor.press("Control+s");
  assert.match(await page.locator("#editorSaveStatus").textContent(), /enregistrée/i,
    "Ctrl+S must confirm local persistence.");
  await editor.press("Control+Enter");
  await page.waitForFunction(() => document.querySelector("#status").textContent.includes("Exécution terminée"));
  assert.match(await page.locator("#regs").textContent(), /AX\s*0008h/,
    "Ctrl+Enter must execute the source and update AX to 0008h.");
  assert.match(await page.locator("#editorCursor").textContent(), /Ligne/,
    "Cursor position must be exposed in the editor status bar.");
  assert.deepEqual(errors, [], "Editor interactions must not produce browser errors.");

  await browser.close();
  console.log("Editor usability: PASS — line numbers, live metrics, auto-save, Tab indentation, label auto-indent, Ctrl+S and Ctrl+Enter.");
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
