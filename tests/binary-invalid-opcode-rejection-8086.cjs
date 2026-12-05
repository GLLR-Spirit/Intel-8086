const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");

const html = fs.readFileSync("index.html", "utf8");
const match = html.match(/<script>([\\s\\S]*?)<\\/script>/);
assert.ok(match, "Inline application script must exist");

const elements = new Map();
function element(id) {
  if (!elements.has(id)) elements.set(id, {
    id, value: "", textContent: "", innerHTML: "", className: "",
    dataset: {}, onclick: null, oninput: null, onchange: null
  });
  return elements.get(id);
}
const context = {
  document: { getElementById: element, querySelectorAll: () => [] },
  localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  console
};
vm.createContext(context);
const injection = "\\nglobalThis.__8086InvalidBinaryApi = {" +
  "\\n disassemble: function (bytes) { return disassembleBytes(bytes); }," +
  "\\n executeBinary: function (bytes, cs, ip, state) { return executeBinary(bytes, cs, ip, state); }" +
  "\\n};\\n})();\\n";
const instrumented = match[1].replace(/\\n\\}\\)\\(\\);\\s*$/, injection);
assert.notEqual(instrumented, match[1], "Test API injection point must exist");
vm.runInContext(instrumented, context, { timeout: 10000 });
const api = context.__8086InvalidBinaryApi;
assert.ok(api, "Invalid-binary audit API must be exposed");

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; }
  catch (error) { failed++; console.error("FAIL " + name + ": " + error.message); }
}
function bytes(values) { return Array.from(values); }

const invalidForms = [
  { name: "F6 /1 réservé", code: [0xF6, 0xC8] },
  { name: "F7 /1 réservé", code: [0xF7, 0xC8] },
  { name: "FF /7 réservé", code: [0xFF, 0xF8] },
  { name: "FF /3 CALL FAR registre interdit", code: [0xFF, 0xD8] },
  { name: "FF /5 JMP FAR registre interdit", code: [0xFF, 0xE8] },
  { name: "C6 /1 réservé", code: [0xC6, 0xC8, 0x7F] },
  { name: "C7 /7 réservé", code: [0xC7, 0xF8, 0x34, 0x12] },
  { name: "LEA ModR/M registre interdit", code: [0x8D, 0xC0] },
  { name: "LES ModR/M registre interdit", code: [0xC4, 0xC0] },
  { name: "LDS ModR/M registre interdit", code: [0xC5, 0xC0] },
  { name: "MOV CS destination interdite", code: [0x8E, 0xC8] },
  { name: "POP groupe 8F /1 réservé", code: [0x8F, 0xC8] }
];

for (const item of invalidForms) {
  test(item.name + " : désassemblage en données brutes", () => {
    const result = api.disassemble(item.code);
    assert.ok(result.rows.length >= 1, "a decoded row must exist");
    assert.ok(result.rows[0].instruction.startsWith("DB "), result.rows[0].instruction);
    assert.deepEqual(bytes(result.rows[0].bytes), item.code.slice(0, result.rows[0].size));
    assert.ok(result.rows[0].size > 0, "decoder must consume at least one byte");
  });

  test(item.name + " : rejet par exécution binaire", () => {
    const result = api.executeBinary(item.code.concat([0xF4]), 0, 0);
    assert.ok(result.error, "unsupported encoding must not execute");
    assert.match(result.error, /Opcode ou forme non pris en charge/i);
    assert.match(result.error, /CS:IP|à 0000h:0000h/i);
  });
}

// Positive control: the rejection path must not reject a valid neighboring form.
test("Contrôle positif : MOV AX,1234h puis HLT s'exécute", () => {
  const result = api.executeBinary([0xB8, 0x34, 0x12, 0xF4], 0, 0);
  assert.ok(!result.error, result.error || "valid binary control failed");
  assert.equal(result.reg.AX, 0x1234);
  assert.equal(result.steps, 2);
  assert.equal(result.execution.mode, "dynamic-binary");
});

console.log("Formes invalides contrôlées : " + invalidForms.length + ".");
console.log("Résultat rejet binaire : " + passed + " réussis, " + failed + " échecs.");
console.log("Portée : rejet des formes réservées/non prises en charge, sans revendiquer une validation exhaustive de tous les opcodes.");
if (failed) process.exit(1);
