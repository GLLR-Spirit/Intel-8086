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
const injection = "\nglobalThis.__testImmediateApi = {" +
  "\n assemble: source => assembleProgram(source)," +
  "\n execute: source => executeAll(source)," +
  "\n binary: bytes => executeBinary(bytes, 0, 0, {})" +
  "\n};\n})();\n";
const instrumented = match[1].replace(/\n\}\)\(\);\s*$/, injection);
assert.notEqual(instrumented, match[1], "test API injection point must exist");
vm.runInContext(instrumented, context, { timeout: 30000 });
const api = context.__testImmediateApi;
assert.ok(api, "TEST immediate API must be exposed");

function parity8(value) {
  let ones = 0;
  for (let bit = 0; bit < 8; bit++) ones += (value >> bit) & 1;
  return Number(ones % 2 === 0);
}
function hex(value, bits) {
  return (value & (bits === 8 ? 0xFF : 0xFFFF))
    .toString(16).toUpperCase().padStart(bits / 4, "0") + "h";
}
function physical(segment, offset) {
  return ((((segment & 0xFFFF) << 4) + (offset & 0xFFFF)) & 0xFFFFF);
}
function oracle(value, immediate, bits) {
  const mask = bits === 8 ? 0xFF : 0xFFFF;
  const sign = bits === 8 ? 0x80 : 0x8000;
  const result = (value & immediate) & mask;
  return {
    result,
    CF: 0,
    OF: 0,
    PF: parity8(result & 0xFF),
    ZF: Number(result === 0),
    SF: Number((result & sign) !== 0)
  };
}

const vectors = {
  8: [
    [0x00, 0xFF], [0x80, 0x80], [0xA5, 0x5A],
    [0x7F, 0x01], [0x55, 0xAA], [0xF0, 0x0F]
  ],
  16: [
    [0x0000, 0xFFFF], [0x8000, 0x8000], [0xA55A, 0x5AA5],
    [0x7FFF, 0x0001], [0x55AA, 0xAA55], [0xF00F, 0x0FF0]
  ]
};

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

for (const bits of [8, 16]) {
  const byteMode = bits === 8;
  const width = byteMode ? "BYTE" : "WORD";
  const acc = byteMode ? "AL" : "AX";
  const reg = byteMode ? "CL" : "CX";

  for (const [initial, immediate] of vectors[bits]) {
    const expected = oracle(initial, immediate, bits);
    for (const targetKind of ["accumulator", "register", "memory"]) {
      let target;
      let initialRegisters = [];
      if (targetKind === "accumulator") {
        target = acc;
        initialRegisters = [byteMode
          ? "MOV AL, " + hex(initial, 8)
          : "MOV AX, " + hex(initial, 16)];
      } else if (targetKind === "register") {
        target = reg;
        initialRegisters = [byteMode
          ? "MOV CX, " + hex(0x3C00 | initial, 16)
          : "MOV CX, " + hex(initial, 16)];
      } else {
        target = width + " PTR [SI]";
        initialRegisters = ["MOV " + target + ", " + hex(initial, bits)];
      }

      const setup = [
        "MOV AX, 1000h",
        "MOV DS, AX",
        "MOV SI, 0200h",
        "MOV BP, 0800h",
        "PUSH BP",
        "POPF",
        ...initialRegisters
      ];
      const source = [
        ...setup,
        "TEST " + target + ", " + hex(immediate, bits),
        "HLT"
      ].join("\n");

      const assembled = api.assemble(source);
      check(assembled && assembled.bytes && assembled.bytes.length > 0,
        bits + "-bit " + targetKind + " TEST immediate assembles");
      const sourceState = api.execute(source);
      const binaryState = api.binary(Array.from(assembled.bytes));

      for (const [mode, state] of [["source", sourceState], ["binary", binaryState]]) {
        const label = bits + "-bit " + targetKind + " " +
          hex(initial, bits) + " TEST " + hex(immediate, bits) + " " + mode;
        check(state && state.error === undefined, label + " execution");
        for (const flag of ["CF", "OF", "PF", "ZF", "SF"])
          equal(state.flags[flag], expected[flag], label + " " + flag);
        equal(state.reg.SI, 0x0200, label + " SI unchanged");
        equal(state.reg.BP, 0x0800, label + " BP unchanged");

        if (targetKind === "accumulator") {
          const expectedAX = byteMode ? (0x1000 | initial) : initial;
          equal(state.reg.AX, expectedAX, label + " accumulator unchanged");
        } else if (targetKind === "register") {
          const expectedCX = byteMode ? (0x3C00 | initial) : initial;
          equal(state.reg.CX, expectedCX, label + " register unchanged");
        } else {
          const address = physical(state.reg.DS, 0x0200);
          equal(state.mem[address], initial & 0xFF, label + " memory low byte unchanged");
          if (!byteMode)
            equal(state.mem[physical(state.reg.DS, 0x0201)],
              (initial >> 8) & 0xFF, label + " memory high byte unchanged");
        }
      }
      programs++;
    }
  }
}

check(programs === 36, "all 36 deterministic TEST immediate programs executed");
console.log("8086 TEST immediate execution matrix: " + programs + " programs.");
console.log("Forms: A8/A9 accumulator immediate and F6/F7 /0 register/memory immediate.");
console.log("Coverage: 8/16-bit, 3 destination classes, 6 operand/immediate vectors per width.");
console.log("Source and binary execution checked against independent AND-result and CF/OF/PF/ZF/SF oracle.");
console.log("Destination/register/memory preservation verified; AF intentionally excluded as undefined.");
console.log("Assertions: " + assertions + " passed.");
