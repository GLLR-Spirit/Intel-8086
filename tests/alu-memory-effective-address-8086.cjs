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
const injection = "\nglobalThis.__aluMemoryEAApi = {" +
  "\n assemble: source => assembleProgram(source)," +
  "\n execute: source => executeAll(source)," +
  "\n binary: (bytes, cs, ip, state) => executeBinary(bytes, cs, ip, state)" +
  "\n};\n})();\n";
const instrumented = match[1].replace(/\n\}\)\(\);\s*$/, injection);
assert.notEqual(instrumented, match[1], "Test API injection point must exist");
vm.runInContext(instrumented, context, { timeout: 15000 });
const api = context.__aluMemoryEAApi;
assert.ok(api, "ALU memory test API must be exposed");

const REG_INIT = [
  "MOV AX, 1000h", "MOV DS, AX",
  "MOV AX, 2000h", "MOV SS, AX",
  "MOV BX, 2200h", "MOV BP, 3200h",
  "MOV SI, 0100h", "MOV DI, 0180h"
];
const EA = ["BX+SI", "BX+DI", "BP+SI", "BP+DI", "SI", "DI", "BP", "BX"];
const OPS = [
  { op: "ADD", carry: 0, initial: 0x7F, immediate: 1 },
  { op: "ADC", carry: 0, initial: 0x7F, immediate: 1 },
  { op: "ADC", carry: 1, initial: 0x7F, immediate: 1 },
  { op: "SUB", carry: 0, initial: 0, immediate: 1 },
  { op: "SBB", carry: 0, initial: 0, immediate: 0 },
  { op: "SBB", carry: 1, initial: 0, immediate: 0 },
  { op: "CMP", carry: 0, initial: 0x8000, immediate: 1 }
];
function hex(value, width) {
  return "0" + value.toString(16).toUpperCase().padStart(width / 4, "0") + "h";
}
function parity8(value) {
  let n = 0;
  for (let i = 0; i < 8; i++) n += (value >> i) & 1;
  return n % 2 === 0 ? 1 : 0;
}
function oracle(a, b, op, carry, bits) {
  const mask = bits === 8 ? 0xFF : 0xFFFF;
  const sign = bits === 8 ? 0x80 : 0x8000;
  const cin = op === "ADC" || op === "SBB" ? carry : 0;
  const add = op === "ADD" || op === "ADC";
  const raw = add ? a + b + cin : a - b - cin;
  const result = raw & mask;
  const signed = x => x & sign ? x - (mask + 1) : x;
  const signedRaw = add ? signed(a) + signed(b) + cin : signed(a) - signed(b) - cin;
  return {
    result,
    CF: add ? (raw > mask ? 1 : 0) : (raw < 0 ? 1 : 0),
    PF: parity8(result & 0xFF),
    AF: add ? (((a & 15) + (b & 15) + cin) > 15 ? 1 : 0)
      : ((a & 15) < ((b & 15) + cin) ? 1 : 0),
    ZF: result === 0 ? 1 : 0,
    SF: result & sign ? 1 : 0,
    OF: signedRaw < -sign || signedRaw > sign - 1 ? 1 : 0
  };
}
function effectiveAddress(mod, rm) {
  if (mod === 0 && rm === 6) return { expr: "[4660]", offset: 0x1234, segment: "DS" };
  const base = EA[rm];
  const values = [0x2300, 0x2380, 0x3300, 0x3380, 0x0100, 0x0180, 0x3200, 0x2200];
  const disp = mod === 0 ? 0 : mod === 1 ? 1 : 0x100;
  const expr = "[" + base + (disp ? "+" + disp : "") + "]";
  return { expr, offset: (values[rm] + disp) & 0xFFFF, segment: [2, 3, 6].includes(rm) ? "SS" : "DS" };
}
function physical(segment, offset) {
  return (((segment & 0xFFFF) << 4) + (offset & 0xFFFF)) & 0xFFFFF;
}
function checkState(state, label, vector, ea, bits) {
  assert.ok(!state.error, label + " execution error: " + state.error);
  const expected = oracle(vector.initial, vector.immediate, vector.op, vector.carry, bits);
  const segment = ea.segment === "SS" ? 0x2000 : 0x1000;
  const address = physical(segment, ea.offset);
  const actualMemory = state.mem[address] | (bits === 16 ? state.mem[(address + 1) & 0xFFFFF] << 8 : 0);
  const expectedMemory = vector.op === "CMP" ? vector.initial : expected.result;
  assert.equal(actualMemory, expectedMemory, label + " memory value");
  for (const flag of ["CF", "PF", "AF", "ZF", "SF", "OF"])
    assert.equal(state.flags[flag], expected[flag], label + " " + flag);
  assert.equal(state.reg.BX, 0x2200, label + " BX preserved");
  assert.equal(state.reg.BP, 0x3200, label + " BP preserved");
  assert.equal(state.reg.SI, 0x0100, label + " SI preserved");
  assert.equal(state.reg.DI, 0x0180, label + " DI preserved");
}

let cases = 0;
let assertions = 0;
const addressModes = [];
for (let mod = 0; mod < 3; mod++) {
  for (let rm = 0; rm < 8; rm++) {
    if (mod === 0 && rm === 6) continue;
    addressModes.push({ mod, rm });
  }
}
addressModes.push({ mod: 0, rm: 6 });
for (const { mod, rm } of addressModes) {
  const ea = effectiveAddress(mod, rm);
  for (const bits of [8, 16]) {
    const width = bits === 8 ? "BYTE" : "WORD";
    for (const vector of OPS) {
      const operand = width + " PTR " + ea.expr;
      const effectiveVector = { ...vector, initial: vector.op === "CMP" ? (bits === 8 ? 0x80 : 0x8000) : vector.initial };
      const setupValue = hex(effectiveVector.initial, bits);
      const immediate = hex(vector.immediate, bits);
      const source = [
        ...REG_INIT,
        "MOV " + operand + ", " + setupValue,
        vector.carry ? "STC" : "CLC",
        vector.op + " " + operand + ", " + immediate,
        "HLT"
      ].join("\n");
      const assembled = api.assemble(source);
      const sourceState = api.execute(source);
      const binaryState = api.binary(Array.from(assembled.bytes), 0, 0, {});
      const label = vector.op + " " + bits + "-bit mod=" + mod + " r/m=" + rm +
        " " + ea.expr + " default=" + ea.segment + " CF=" + vector.carry;
      checkState(sourceState, label + " source", effectiveVector, ea, bits);
      checkState(binaryState, label + " binary", effectiveVector, ea, bits);
      assertions += 24;
      cases++;
    }
  }
}
console.log("ALU memory effective-address matrix: " + addressModes.length +
  " ModR/M address forms × 2 widths × 7 operation/carry configurations = " + cases + " programs.");
console.log("Each program checked in source and binary execution; memory writeback, CMP preservation, registers, and CF/PF/AF/ZF/SF/OF verified.");
console.log("Addressing covers BX/SI/DI combinations, BP-based SS defaults, DS defaults, direct disp16, disp8 and disp16.");
console.log("Assertion accounting: " + assertions + " checks.");
