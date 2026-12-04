const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");

const html = fs.readFileSync("index.html", "utf8");
const match = html.match(/<script>([\s\S]*?)<\/script>/);
assert.ok(match, "inline application script must exist");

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
const injection = "\nglobalThis.__testMemoryEAApi = {" +
  "\n assemble: source => assembleProgram(source)," +
  "\n execute: source => executeAll(source)," +
  "\n binary: (bytes, cs, ip, state) => executeBinary(bytes, cs, ip, state)" +
  "\n};\n})();\n";
const instrumented = match[1].replace(/\n\}\)\(\);\s*$/, injection);
assert.notEqual(instrumented, match[1], "test API injection point must exist");
vm.runInContext(instrumented, context, { timeout: 30000 });
const api = context.__testMemoryEAApi;
assert.ok(api, "TEST memory effective-address API must be exposed");

const EA = ["BX+SI", "BX+DI", "BP+SI", "BP+DI", "SI", "DI", "BP", "BX"];
const BASE_VALUES = [0x2300, 0x2380, 0x3300, 0x3380, 0x0100, 0x0180, 0x3200, 0x2200];
const VECTORS = {
  8: [
    [0xA5, 0xFF], [0x80, 0x80], [0x55, 0xAA], [0xF0, 0x0F]
  ],
  16: [
    [0xA55A, 0xFFFF], [0x8000, 0x8000], [0x55AA, 0xAA55], [0xF00F, 0x0FF0]
  ]
};

function hex(value, bits) {
  return value.toString(16).toUpperCase().padStart(bits / 4, "0") + "h";
}
function parity8(value) {
  let ones = 0;
  for (let bit = 0; bit < 8; bit++) ones += (value >> bit) & 1;
  return Number(ones % 2 === 0);
}
function physical(segment, offset) {
  return ((((segment & 0xFFFF) << 4) + (offset & 0xFFFF)) & 0xFFFFF);
}
function effectiveAddress(mod, rm) {
  if (mod === 0 && rm === 6)
    return { expr: "[4660]", offset: 0x1234, segment: "DS" };
  const displacement = mod === 0 ? 0 : mod === 1 ? 1 : 0x100;
  const base = EA[rm];
  return {
    expr: "[" + base + (displacement ? "+" + displacement : "") + "]",
    offset: (BASE_VALUES[rm] + displacement) & 0xFFFF,
    segment: [2, 3, 6].includes(rm) ? "SS" : "DS"
  };
}
function oracle(value, mask, bits) {
  const widthMask = bits === 8 ? 0xFF : 0xFFFF;
  const sign = bits === 8 ? 0x80 : 0x8000;
  const result = (value & mask) & widthMask;
  return {
    result,
    CF: 0,
    OF: 0,
    PF: parity8(result & 0xFF),
    ZF: Number(result === 0),
    SF: Number((result & sign) !== 0)
  };
}

let programs = 0;
let assertions = 0;
function equal(actual, expected, label) {
  assert.equal(actual, expected, label);
  assertions++;
}
function check(condition, label) {
  assert.ok(condition, label);
  assertions++;
}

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
    const byteMode = bits === 8;
    const width = byteMode ? "BYTE" : "WORD";
    const sourceReg = byteMode ? "CL" : "CX";
    const segmentValue = ea.segment === "SS" ? 0x2000 : 0x1000;
    for (const [initial, mask] of VECTORS[bits]) {
      const expected = oracle(initial, mask, bits);
      const registerValue = byteMode ? (0x3C00 | mask) : mask;
      const memoryOperand = width + " PTR " + ea.expr;
      const source = [
        "MOV AX, 1000h",
        "MOV DS, AX",
        "MOV AX, 2000h",
        "MOV SS, AX",
        "MOV BX, 2200h",
        "MOV BP, 3200h",
        "MOV SI, 0100h",
        "MOV DI, 0180h",
        "MOV CX, " + hex(registerValue, 16),
        "MOV " + memoryOperand + ", " + hex(initial, bits),
        "MOV DX, 0800h",
        "PUSH DX",
        "POPF",
        "STC",
        "TEST " + memoryOperand + ", " + sourceReg,
        "HLT"
      ].join("\n");

      const assembled = api.assemble(source);
      check(assembled && assembled.bytes && assembled.bytes.length > 0,
        bits + "-bit " + ea.expr + " TEST assembles");
      const sourceState = api.execute(source);
      const binaryState = api.binary(Array.from(assembled.bytes), 0, 0, {});
      const label = bits + "-bit TEST " + ea.expr +
        " mod=" + mod + " rm=" + rm + " default=" + ea.segment +
        " value=" + hex(initial, bits) + " mask=" + hex(mask, bits);

      for (const [mode, state] of [["source", sourceState], ["binary", binaryState]]) {
        const current = label + " " + mode;
        check(state && state.error === undefined, current + " execution");
        for (const flag of ["CF", "OF", "PF", "ZF", "SF"])
          equal(state.flags[flag], expected[flag], current + " " + flag);
        equal(state.reg.BX, 0x2200, current + " BX preserved");
        equal(state.reg.BP, 0x3200, current + " BP preserved");
        equal(state.reg.SI, 0x0100, current + " SI preserved");
        equal(state.reg.DI, 0x0180, current + " DI preserved");
        equal(state.reg.CX, registerValue, current + " source register preserved");
        equal(state.reg.DX, 0x0800, current + " DX preserved");
        equal(state.reg.DS, 0x1000, current + " DS preserved");
        equal(state.reg.SS, 0x2000, current + " SS preserved");

        const segment = ea.segment === "SS" ? state.reg.SS : state.reg.DS;
        const address = physical(segment, ea.offset);
        equal(state.mem[address], initial & 0xFF, current + " memory low byte unchanged");
        if (!byteMode)
          equal(state.mem[physical(segment, (ea.offset + 1) & 0xFFFF)],
            (initial >> 8) & 0xFF, current + " memory high byte unchanged");
      }
      programs++;
    }
  }
}

check(programs === 192, "all 24 address forms × 2 widths × 4 vectors executed");
console.log("8086 TEST memory effective-address matrix: " + programs + " programs.");
console.log("Coverage: 24 ModR/M address forms × byte/word × 4 independent data/mask vectors.");
console.log("Every program checked through source and binary execution against independent AND/FLAGS equations.");
console.log("Verified: CF/OF/PF/ZF/SF, memory non-writeback, source-register preservation, DS/SS defaults and address registers.");
console.log("AF intentionally excluded because it is undefined for TEST on 8086.");
console.log("Assertions: " + assertions + " passed.");
