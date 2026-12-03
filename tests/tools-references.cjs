"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const html = fs.readFileSync("index.html", "utf8");
const tools = html.match(/<section class="view" id="view-tools">([\\s\\S]*?)<\\/section>/);
assert.ok(tools, "Tools and references view must exist");
const view = tools[1];
for (const id of [
  "number", "base", "bin", "dec", "hex", "oct", "convertStatus",
  "addressSegment", "addressOffset", "physicalAddress", "addressFormula",
  "asciiSearch", "asciiCount", "asciiRows", "runSelfTests",
  "openInstructionReference", "exportBackup", "backupFile", "restoreBackup"
]) assert.ok(view.includes('id="' + id + '"'), "Missing tools control: " + id);
for (const label of [
  "Convertisseur numérique 16 bits", "Calculateur d’adresse physique",
  "Table ASCII (0–127)", "Registres du 8086", "Registre FLAGS",
  "Modes d’adressage — mémo", "Références techniques", "Vérification du moteur"
]) assert.ok(view.includes(label), "Missing tools section: " + label);
assert.match(view, /9800722-03_The_8086_Family_Users_Manual_Oct79\.pdf/, "Primary Intel architecture manual link is required");
assert.match(view, /9800640-02%20MCS-86%20Macro%20Assembly%20Language%20Reference%20Manual-Sep79\.pdf/, "Intel assembler reference link is required");
assert.match(view, /docs\\/coverage-audit-8086\\.md/, "Coverage audit link is required");
assert.match(html, /function calculatePhysicalAddress\\(\\)/, "Physical address calculation must be implemented");
assert.match(html, /function renderAscii\\(\\)/, "ASCII table rendering and filtering must be implemented");
assert.match(html, /0xFFFFF/, "Physical address must be masked to the 20-bit address space");
console.log("Tools and references structure: PASS — converter, 20-bit address calculator, ASCII table, architecture quick references, and primary documentation links.");
