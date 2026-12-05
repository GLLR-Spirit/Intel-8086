const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");

const html = fs.readFileSync("index.html", "utf8");
const match = html.match(/<script>([\s\S]*?)<\/script>/);
assert.ok(match, "application script is present");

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
const injection = "\nglobalThis.prefixNegativeApi = {" +
  "\n disassemble: bytes => disassembleBytes(bytes)," +
  "\n binary: bytes => executeBinary(bytes, 0, 0, {})" +
  "\n};\n})();\n";
const instrumented = match[1].replace(/\n\}\)\(\);\s*$/, injection);
assert.notEqual(instrumented, match[1], "application IIFE instrumentation point exists");
vm.runInContext(instrumented, context, { timeout: 30000 });
const api = context.prefixNegativeApi;
assert.ok(api);

let assertions = 0;
function check(condition, message) {
  assert.ok(condition, message);
  assertions++;
}
function rejects(fn, pattern, message) {
  assert.throws(fn, pattern, message);
  assertions++;
}
function decodeDB(bytes, message) {
  const result = api.disassemble(bytes);
  check(result.rows.length === 1, message + " yields one row");
  check(result.rows[0].instruction.startsWith("DB "), message + " is not represented as a valid instruction");
  check(result.rows[0].bytes.length === bytes.length, message + " consumes the complete byte sequence");
}
function executionRejects(bytes, message) {
  const result = api.binary(bytes);
  check(result && typeof result.error === "string",
    message + " is rejected by binary execution");
  check(/Opcode ou forme non pris en charge|Flux tronqué|Préfixe/i.test(result.error),
    message + " reports a decoder/unsupported-form diagnostic");
}

// Prefixes at end-of-stream and duplicate members of one prefix class.
for (const [byte, name] of [[0x26, "ES"], [0x2E, "CS"], [0x36, "SS"], [0x3E, "DS"],
  [0xF0, "LOCK"], [0xF2, "REPNE"], [0xF3, "REP"]]) {
  rejects(() => api.disassemble([byte]), /Préfixe isolé|Préfixe de segment isolé/,
    name + " isolated prefix is rejected");
  executionRejects([byte], name + " isolated prefix");
}
for (const [bytes, name] of [
  [[0x26, 0x2E, 0xA4], "two segment overrides"],
  [[0xF0, 0xF0, 0xFE, 0x07], "two LOCK prefixes"],
  [[0xF2, 0xF3, 0xA4], "REPNE followed by REP"],
  [[0xF3, 0xF2, 0xA4], "REP followed by REPNE"]
]) {
  rejects(() => api.disassemble(bytes), /répété|répétés|Préfixes REP/i,
    name + " is rejected by the decoder");
  executionRejects(bytes, name);
}

// Prefix classes may be combined, but an override or repeat prefix must
// decorate an instruction form that the decoder supports.
for (const [bytes, name] of [
  [[0x26, 0x90], "segment override before NOP"],
  [[0x3E, 0xF4], "segment override before HLT"],
  [[0xF3, 0x90], "REP before NOP"],
  [[0xF2, 0x90], "REPNE before NOP"],
  [[0xF3, 0x8B, 0xC0], "REP before register-only MOV"]
]) {
  decodeDB(bytes, name);
  executionRejects(bytes, name);
}

// A prefix followed by an incomplete instruction body must not be silently
// accepted as a complete instruction.
for (const [bytes, name] of [
  [[0x26, 0x8B], "segment override plus truncated MOV"],
  [[0xF0, 0xFF], "LOCK plus truncated group opcode"],
  [[0xF3, 0xA4, 0x8B], "valid REP string followed by truncated MOV"]
]) {
  rejects(() => api.disassemble(bytes), /Flux tronqué/,
    name + " is rejected as truncated");
  executionRejects(bytes, name);
}

// Two combined-prefix examples supported by this model remain decodable.
// LOCK's electrical bus effect is deliberately not asserted here.
for (const [bytes, expected, name] of [
  [[0xF0, 0xF3, 0xA4], "LOCK REP MOVSB", "LOCK + REP MOVSB"],
  [[0x2E, 0xF3, 0xA4], "CS: REP MOVSB", "CS override + REP MOVSB"]
]) {
  const result = api.disassemble(bytes);
  check(result.rows.length === 1, name + " yields one row");
  check(result.rows[0].instruction === expected, name + " retains its prefix interpretation");
  check(result.rows[0].bytes.length === bytes.length, name + " preserves exact byte length");
}

console.log("8086 binary prefix negative audit: " + assertions + " assertions passed.");
console.log("Scope: isolated/repeated prefixes, invalid REP/segment contexts, truncated bodies, and two supported combined-prefix forms.");
console.log("No claim is made about electrical LOCK signalling, bus atomicity, or exhaustive prefix permutations.");
