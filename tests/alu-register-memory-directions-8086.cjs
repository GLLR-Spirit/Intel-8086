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
const injection = "\nglobalThis.__aluRegMemApi = {" +
  "\n assemble: source => assembleProgram(source)," +
  "\n execute: source => executeAll(source)," +
  "\n binary: (bytes, cs, ip, state) => executeBinary(bytes, cs, ip, state)" +
  "\n};\n})();\n";
const instrumented = match[1].replace(/\n\}\)\(\);\s*$/, injection);
assert.notEqual(instrumented, match[1], "Test API injection point must exist");
vm.runInContext(instrumented, context, { timeout: 15000 });
const api = context.__aluRegMemApi;
assert.ok(api, "ALU register/memory test API must be exposed");

const REG_INIT = [
  "MOV AX, 1000h", "MOV DS, AX",
  "MOV AX, 2000h", "MOV SS, AX",
  "MOV BX, 2200h", "MOV BP, 3200h",
  "MOV SI, 0100h", "MOV DI, 0180h"
];
const EA = ["BX+SI", "BX+DI", "BP+SI", "BP+DI", "SI", "DI", "BP", "BX"];
const OPS = [
  { op: "ADD", carry: 0 },
  { op: "ADC", carry: 0 },
  { op: "ADC", carry: 1 },
  { op: "SUB", carry: 0 },
  { op: "SBB", carry: 0 },
  { op: "SBB", carry: 1 },
  { op: "CMP", carry: 0 }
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
  return {
    expr: "[" + base + (disp ? "+" + disp : "") + "]",
    offset: (values[rm] + disp) & 0xFFFF,
    segment: [2, 3, 6].includes(rm) ? "SS" : "DS"
  };
}
function physical(segment, offset) {
  return (((segment & 0xFFFF) << 4) + (offset & 0xFFFF)) & 0xFFFFF;
}
function checkState(state, label, expectedFlags, expectedMemory, expectedAX, ea, bits) {
  assert.ok(!state.error, label + " execution error: " + state.error);
  const segment = ea.segment === "SS" ? 0x2000 : 0x1000;
  const address = physical(segment, ea.offset);
  const actualMemory = state.mem[address] | (bits === 16 ? state.mem[(address + 1) & 0xFFFFF] << 8 : 0);
  assert.equal(actualMemory, expectedMemory, label + " memory");
  for (const flag of ["CF", "PF", "AF", "ZF", "SF", "OF"])
    assert.equal(state.flags[flag], expectedFlags[flag], label + " " + flag);
  assert.equal(state.reg.AX, expectedAX, label + " AX");
  assert.equal(state.reg.BX, 0x2200, label + " BX");
  assert.equal(state.reg.BP, 0x3200, label + " BP");
  assert.equal(state.reg.SI, 0x0100, label + " SI");
  assert.equal(state.reg.DI, 0x0180, label + " DI");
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
    const sign = bits === 8 ? 0x80 : 0x8000;
    const regName = bits === 8 ? "AL" : "AX";
    const initialAX = bits === 8 ? 0xA501 : 0x0001;
    const regValue = 1;
    for (const direction of ["memory-destination", "register-destination"]) {
      for (const vector of OPS) {
        const memoryValue = vector.op === "ADD" || vector.op === "ADC" ? sign - 1 : 0;
        const a = direction === "memory-destination" ? memoryValue : regValue;
        const b = direction === "memory-destination" ? regValue : memoryValue;
        const expected = oracle(a, b, vector.op, vector.carry, bits);
        const operand = width + " PTR " + ea.expr;
        const regInit = hex(initialAX, 16);
        const memoryInit = hex(memoryValue, bits);
        const carrySetup = vector.carry ? "STC" : "CLC";
        const instruction = direction === "memory-destination"
          ? vector.op + " " + operand + ", " + regName
          : vector.op + " " + regName + ", " + operand;
        const source = [
          ...REG_INIT,
          "MOV " + operand + ", " + memoryInit,
          "MOV AX, " + regInit,
          carrySetup,
          instruction,
          "HLT"
        ].join("\n");
        const assembled = api.assemble(source);
        const sourceState = api.execute(source);
        const binaryState = api.binary(Array.from(assembled.bytes), 0, 0, {});
        const writesMemory = direction === "memory-destination" && vector.op !== "CMP";
        const expectedMemory = writesMemory ? expected.result : memoryValue;
        const writesRegister = direction === "register-destination" && vector.op !== "CMP";
        const expectedAX = writesRegister
          ? (bits === 8 ? ((initialAX & 0xFF00) | expected.result) : expected.result)
          : initialAX;
        const label = vector.op + " " + bits + "-bit " + direction +
          " mod=" + mod + " r/m=" + rm + " " + ea.expr + " CF=" + vector.carry;
        checkState(sourceState, label + " source", expected, expectedMemory, expectedAX, ea, bits);
        checkState(binaryState, label + " binary", expected, expectedMemory, expectedAX, ea, bits);
        assertions += 26;
        cases++;
      }
    }
  }
}
console.log("ALU register/memory direction matrix: " + addressModes.length +
  " ModR/M forms × 2 widths × 2 operand directions × 7 operation/carry configurations = " + cases + " programs.");
console.log("Both source and binary execution checked; memory/register writeback, CMP preservation, segment defaults, registers, and six arithmetic FLAGS verified.");
console.log("Assertion accounting: " + assertions + " checks.");
