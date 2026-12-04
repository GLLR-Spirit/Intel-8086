const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");

const html = fs.readFileSync("index.html", "utf8");
const match = html.match(/<script>([\s\S]*?)<\/script>/);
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
const injection = "\nglobalThis.__8086ALUExhaustiveApi = {" +
  "\n assemble: source => assembleProgram(source)," +
  "\n execute: source => executeAll(source)," +
  "\n binary: (bytes, cs, ip, state) => executeBinary(bytes, cs, ip, state)" +
  "\n};\n})();\n";
const instrumented = match[1].replace(/\n\}\)\(\);\s*$/, injection);
assert.notEqual(instrumented, match[1], "Test API injection point must exist");
vm.runInContext(instrumented, context, { timeout: 15000 });
const api = context.__8086ALUExhaustiveApi;
assert.ok(api, "ALU exhaustive audit API must be exposed");

function parity8(value) {
  let count = 0;
  value &= 0xFF;
  for (let bit = 0; bit < 8; bit++) count += (value >> bit) & 1;
  return count % 2 === 0 ? 1 : 0;
}
function signed8(value) {
  return value & 0x80 ? value - 0x100 : value;
}
function reference(a, b, op, carryIn) {
  const add = op === "ADD" || op === "ADC";
  const cin = op === "ADC" || op === "SBB" ? carryIn : 0;
  const raw = add ? a + b + cin : a - b - cin;
  const result = raw & 0xFF;
  const signedRaw = add
    ? signed8(a) + signed8(b) + cin
    : signed8(a) - signed8(b) - cin;
  return {
    result,
    CF: add ? (raw > 0xFF ? 1 : 0) : (raw < 0 ? 1 : 0),
    PF: parity8(result),
    AF: add
      ? (((a & 0x0F) + (b & 0x0F) + cin) > 0x0F ? 1 : 0)
      : ((a & 0x0F) < ((b & 0x0F) + cin) ? 1 : 0),
    ZF: result === 0 ? 1 : 0,
    SF: result & 0x80 ? 1 : 0,
    OF: signedRaw < -128 || signedRaw > 127 ? 1 : 0
  };
}
function physical(segment, offset) {
  return (((segment & 0xFFFF) << 4) + (offset & 0xFFFF)) & 0xFFFFF;
}
function flagWord(state, offset) {
  const address = physical(state.reg.DS, (state.reg.DI + offset) & 0xFFFF);
  return state.mem[address] | (state.mem[(address + 1) & 0xFFFFF] << 8);
}
function assertFlags(word, expected, label) {
  const bits = { CF: 0, PF: 2, AF: 4, ZF: 6, SF: 7, OF: 11 };
  for (const [name, bit] of Object.entries(bits)) {
    assert.equal((word >> bit) & 1, expected[name], label + " " + name);
  }
}

let passed = 0;
let failed = 0;
const failures = [];
function test(a, b) {
  const carryIn = (a ^ b) & 1;
  const source = [
    "MOV AX, 1000h",
    "MOV DS, AX",
    "MOV DI, 0200h",
    "MOV SP, 0F000h",
    "MOV AL, " + a.toString(16) + "h",
    "MOV BL, " + b.toString(16) + "h",
    "MOV CL, " + a.toString(16) + "h",
    "MOV DL, " + b.toString(16) + "h",
    "MOV CH, " + a.toString(16) + "h",
    "MOV DH, " + b.toString(16) + "h",
    "MOV AH, " + a.toString(16) + "h",
    "MOV BH, " + b.toString(16) + "h",
    "MOV BYTE PTR [DI+10], " + a.toString(16) + "h",
    "CLC",
    "ADD CL, DL",
    "PUSHF", "POP SI", "MOV WORD PTR [DI], SI",
    carryIn ? "STC" : "CLC",
    "ADC CH, DH",
    "PUSHF", "POP SI", "MOV WORD PTR [DI+2], SI",
    carryIn ? "STC" : "CLC",
    "SBB AH, BH",
    "PUSHF", "POP SI", "MOV WORD PTR [DI+4], SI",
    "CLC",
    "SUB BYTE PTR [DI+10], BL",
    "PUSHF", "POP SI", "MOV WORD PTR [DI+6], SI",
    "CMP AL, BL",
    "PUSHF", "POP SI", "MOV WORD PTR [DI+8], SI",
    "HLT"
  ].join("\n");

  try {
    const assembled = api.assemble(source);
    const bytes = Array.from(assembled.bytes);
    const sourceState = api.execute(source);
    const binaryState = api.binary(bytes, 0, 0, {});
    for (const [mode, state] of [["source", sourceState], ["binary", binaryState]]) {
      assert.ok(!state.error, mode + " execution: " + state.error);
      assert.equal(state.reg.AX & 0xFF, a, mode + " CMP left operand preserved");
      assert.equal(state.reg.BX & 0xFF, b, mode + " CMP right operand preserved");
      assert.equal(state.reg.CX & 0xFF, reference(a, b, "ADD", 0).result, mode + " ADD result");
      assert.equal(state.reg.CX >> 8, reference(a, b, "ADC", carryIn).result, mode + " ADC result");
      assert.equal(state.reg.AX >> 8, reference(a, b, "SBB", carryIn).result, mode + " SBB result");
      const memoryAddress = physical(state.reg.DS, (state.reg.DI + 10) & 0xFFFF);
      assert.equal(state.mem[memoryAddress], reference(a, b, "SUB", 0).result, mode + " SUB result");
      assertFlags(flagWord(state, 0), reference(a, b, "ADD", 0), mode + " ADD flags");
      assertFlags(flagWord(state, 2), reference(a, b, "ADC", carryIn), mode + " ADC flags");
      assertFlags(flagWord(state, 4), reference(a, b, "SBB", carryIn), mode + " SBB flags");
      assertFlags(flagWord(state, 6), reference(a, b, "SUB", 0), mode + " SUB flags");
      assertFlags(flagWord(state, 8), reference(a, b, "CMP", 0), mode + " CMP flags");
    }
    passed++;
  } catch (error) {
    failed++;
    if (failures.length < 20) failures.push(
      "a=" + a.toString(16).padStart(2, "0") +
      " b=" + b.toString(16).padStart(2, "0") + ": " + error.message
    );
  }
}

// Every possible 8-bit operand pair is checked. ADC and SBB alternate both
// carry-in states deterministically across the complete 256×256 pair space.
// All five operations are checked in source and assembled-binary execution.
// FLAGS are captured immediately after each operation; undefined flags are
// deliberately not asserted.
for (let a = 0; a < 256; a++) {
  for (let b = 0; b < 256; b++) {
    test(a, b);
    // Each simulator run allocates a 1 MiB memory image. Reclaim temporary
    // source/binary states periodically instead of allowing Node's heap to
    // grow until the runner's memory ceiling is reached.
    if (((a * 256 + b + 1) & 0xFF) === 0 && global.gc) global.gc();
  }
}

console.log("Exhaustive 8-bit ALU operand pairs: " + passed + "/65536 pairs.");
console.log("Operations: ADD, ADC, SUB, SBB, CMP; source and binary paths.");
console.log("ADC/SBB carry-in states: both represented across the full pair matrix.");
console.log("Independent checks: result, CF, PF, AF, ZF, SF and OF.");
if (failures.length) {
  for (const failure of failures) console.error("FAIL " + failure);
}
if (failed) {
  console.error("Failures: " + failed);
  process.exit(1);
}
