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
const injection = "\nglobalThis.__aluLogicalImmediateApi = {" +
  "\n assemble: source => assembleProgram(source)," +
  "\n execute: source => executeAll(source)," +
  "\n binary: (bytes, cs, ip, state) => executeBinary(bytes, cs, ip, state)" +
  "\n};\n})();\n";
const instrumented = match[1].replace(/\n\}\)\(\);\s*$/, injection);
assert.notEqual(instrumented, match[1], "test API injection point must exist");
vm.runInContext(instrumented, context, { timeout: 30000 });
const api = context.__aluLogicalImmediateApi;
assert.ok(api, "logical immediate API must be exposed");

const OPS = ["OR", "AND", "XOR"];
const TARGETS = {
  8: ["AL", "CL", "BYTE PTR [SI]"],
  16: ["AX", "CX", "WORD PTR [SI]"]
};
function parity8(value) {
  let ones = 0;
  for (let bit = 0; bit < 8; bit++) ones += (value >> bit) & 1;
  return ones % 2 === 0 ? 1 : 0;
}
function oracle(a, b, op, bits) {
  const mask = bits === 8 ? 0xFF : 0xFFFF;
  const sign = bits === 8 ? 0x80 : 0x8000;
  a &= mask;
  b &= mask;
  const result = (op === "OR" ? a | b : op === "AND" ? a & b : a ^ b) & mask;
  return {
    result,
    CF: 0,
    OF: 0,
    PF: parity8(result & 0xFF),
    ZF: Number(result === 0),
    SF: Number((result & sign) !== 0)
  };
}
function hex(value, bits) {
  return "0" + (value & (bits === 8 ? 0xFF : 0xFFFF))
    .toString(16).toUpperCase().padStart(bits / 4, "0") + "h";
}
let cases = 0;
let assertions = 0;
function check(condition, message) {
  assert.ok(condition, message);
  assertions++;
}
function equal(actual, expected, message) {
  assert.equal(actual, expected, message);
  assertions++;
}

// Immediate groups 80h, 81h and sign-extended 83h. AF is intentionally
// excluded: the 8086 leaves AF undefined for logical operations.
const FORMS = [
  { name: "80-byte", bits: 8, literal: "7Fh", effective: 0x7F },
  { name: "81-word", bits: 16, literal: "1234h", effective: 0x1234 },
  { name: "83-sign-extended-minus-one", bits: 16, literal: "-1", effective: 0xFFFF },
  { name: "83-sign-extended-plus-127", bits: 16, literal: "127", effective: 0x007F }
];
for (const form of FORMS) {
  const bits = form.bits;
  const registerInitial = bits === 8 ? 0xA5 : 0xA55A;
  for (const op of OPS) {
    for (const carry of [0, 1]) {
      for (const target of TARGETS[bits]) {
        const initial = registerInitial;
        const expected = oracle(initial, form.effective, op, bits);
        const isMemory = target.includes("PTR");
        const setup = [
          "MOV AX, 1000h", "MOV DS, AX",
          "MOV SI, 0200h",
          "MOV " + (bits === 8 ? "AL" : "AX") + ", " + hex(initial, bits),
          "MOV " + (bits === 8 ? "CL" : "CX") + ", " + hex(initial, bits)
        ];
        if (isMemory) setup.push("MOV " + target + ", " + hex(initial, bits));
        setup.push(carry ? "STC" : "CLC");
        const source = [
          ...setup,
          op + " " + target + ", " + form.literal,
          "HLT"
        ].join("\n");
        const assembled = api.assemble(source);
        check(assembled && assembled.bytes && assembled.bytes.length > 0,
          form.name + " " + op + " assembled");
        const sourceState = api.execute(source);
        const binaryState = api.binary(Array.from(assembled.bytes), 0, 0, {});
        const label = form.name + " " + op + " " + target + " CF-in=" + carry;
        for (const [mode, state] of [["source", sourceState], ["binary", binaryState]]) {
          check(state && state.error === undefined, label + " " + mode + " execution");
          for (const flag of ["CF", "OF", "PF", "ZF", "SF"])
            equal(state.flags[flag], expected[flag], label + " " + mode + " " + flag);
          if (isMemory) {
            const address = (((state.reg.DS & 0xFFFF) << 4) + 0x0200) & 0xFFFFF;
            const actual = state.mem[address] |
              (bits === 16 ? state.mem[(address + 1) & 0xFFFFF] << 8 : 0);
            equal(actual, expected.result, label + " " + mode + " memory result");
          } else {
            const reg = target === "AL" ? "AX" : target === "CL" ? "CX" : target;
            const actual = bits === 8 ? state.reg[reg] & 0xFF : state.reg[reg];
            equal(actual, expected.result, label + " " + mode + " register result");
            if (bits === 8 && target === "AL")
              equal(state.reg.AX & 0xFF00, 0x1000, label + " " + mode + " AH preserved");
          }
          equal(state.reg.SI, 0x0200, label + " " + mode + " SI preserved");
        }
        cases++;
      }
    }
  }
}
check(cases === 4 * 3 * 2 * 3, "all immediate forms, logical operations, carry states and target classes executed");
console.log("ALU logical-immediate matrix: " + cases +
  " programs; 80h byte, 81h word and 83h sign-extended forms.");
console.log("OR/AND/XOR source and binary execution checked against independent bitwise result and CF/OF/PF/ZF/SF equations.");
console.log("AF deliberately excluded because it is undefined for 8086 logical operations.");
console.log("Assertions: " + assertions + " passed.");
