"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const html = fs.readFileSync("index.html", "utf8");
const start = html.indexOf('<section class="view" id="view-tools">');
assert.notEqual(start, -1, "Tools and references view must exist");
const end = html.indexOf("</section>", start);
assert.notEqual(end, -1, "Tools and references view must close");
const view = html.slice(start, end);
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
for (const reference of [
  "9800722-03_The_8086_Family_Users_Manual_Oct79.pdf",
  "9800640-02%20MCS-86%20Macro%20Assembly%20Language%20Reference%20Manual-Sep79.pdf",
  "docs/coverage-audit-8086.md",
  "docs/instruction-inventory-8086.md",
  "docs/audit-reference-8086.md"
]) assert.ok(view.includes(reference), "Missing technical reference: " + reference);
assert.ok(html.includes("function calculatePhysicalAddress()"), "Physical address calculation must be implemented");
assert.ok(html.includes("function renderAscii()"), "ASCII table rendering and filtering must be implemented");
assert.ok(html.includes("0xFFFFF"), "Physical address must be masked to the 20-bit address space");
console.log("Tools and references structure: PASS — converter, 20-bit address calculator, ASCII table, architecture quick references, and primary documentation links.");
