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
const injection = "\nglobalThis.__aluImmediateApi = {" +
  "\n assemble: source => assembleProgram(source)," +
  "\n execute: source => executeAll(source)," +
  "\n binary: (bytes, cs, ip, state) => executeBinary(bytes, cs, ip, state)" +
  "\n};\n})();\n";
const instrumented = match[1].replace(/\n\}\)\(\);\s*$/, injection);
assert.notEqual(instrumented, match[1], "test API injection point must exist");
vm.runInContext(instrumented, context, { timeout: 30000 });
const api = context.__aluImmediateApi;
assert.ok(api, "immediate ALU API must be exposed");

const OPS = ["ADD", "ADC", "SUB", "SBB", "CMP"];
const TARGETS = {
  8: ["AL", "CL", "BYTE PTR [SI]"],
  16: ["AX", "CX", "WORD PTR [SI]"]
};
function parity8(value) {
  let ones = 0;
  for (let bit = 0; bit < 8; bit++) ones += (value >> bit) & 1;
  return ones % 2 === 0 ? 1 : 0;
}
function oracle(a, b, op, carry, bits) {
  const mask = bits === 8 ? 0xFF : 0xFFFF;
  const sign = bits === 8 ? 0x80 : 0x8000;
  const cin = op === "ADC" || op === "SBB" ? carry : 0;
  const addition = op === "ADD" || op === "ADC";
  const raw = addition ? a + b + cin : a - b - cin;
  const result = raw & mask;
  const signed = value => value & sign ? value - (mask + 1) : value;
  const signedRaw = addition
    ? signed(a) + signed(b) + cin
    : signed(a) - signed(b) - cin;
  return {
    result,
    CF: addition ? Number(raw > mask) : Number(raw < 0),
    PF: parity8(result & 0xFF),
    AF: addition
      ? Number((a & 15) + (b & 15) + cin > 15)
      : Number((a & 15) < (b & 15) + cin),
    ZF: Number(result === 0),
    SF: Number((result & sign) !== 0),
    OF: Number(signedRaw < -sign || signedRaw > sign - 1)
  };
}
function hex(value, bits) {
  return "0" + (value & (bits === 8 ? 0xFF : 0xFFFF))
    .toString(16).toUpperCase().padStart(bits / 4, "0") + "h";
}
function physical(segment, offset) {
  return (((segment & 0xFFFF) << 4) + (offset & 0xFFFF)) & 0xFFFFF;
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

// 80h byte immediate, 81h word immediate and 83h sign-extended byte immediate.
// The source and binary execution engines are checked against independent
// arithmetic/FLAGS equations. The 83h vectors include negative and positive
// signed-byte immediates; the expected operand is sign-extended to 16 bits.
const FORMS = [
  { name: "80-byte", bits: 8, immediate: 0x7F, literal: "7Fh", effective: 0x7F },
  { name: "81-word", bits: 16, immediate: 0x1234, literal: "1234h", effective: 0x1234 },
  { name: "83-sign-extended-minus-one", bits: 16, immediate: 0xFF, literal: "-1", effective: 0xFFFF },
  { name: "83-sign-extended-plus-127", bits: 16, immediate: 0x7F, literal: "127", effective: 0x007F }
];
for (const form of FORMS) {
  const bits = form.bits;
  const mask = bits === 8 ? 0xFF : 0xFFFF;
  const width = bits === 8 ? "BYTE" : "WORD";
  const registerInitial = bits === 8 ? 0x80 : 0x8000;
  for (const op of OPS) {
    for (const carry of [0, 1]) {
      // ADC/SBB need both incoming-CF states; other operations are repeated
      // with both setup states to ensure their results do not consume CF.
      for (const target of TARGETS[bits]) {
        const initial = op === "CMP" ? (bits === 8 ? 0x80 : 0x8000)
          : op === "SUB" || op === "SBB" ? 0 : registerInitial;
        const expected = oracle(initial, form.effective, op, carry, bits);
        const isMemory = target.includes("PTR");
        const isAccumulator = target === "AL" || target === "AX";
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
        check(assembled && assembled.bytes && assembled.bytes.length > 0, form.name + " " + op + " assembled");
        const sourceState = api.execute(source);
        if (form.name === "83-sign-extended-minus-one" && op === "ADD" && target === "AX" && carry === 0) console.log("DEBUG SOURCE", JSON.stringify({reg:sourceState.reg,flags:sourceState.flags,trace:sourceState.instructionTrace}));
        const binaryState = api.binary(Array.from(assembled.bytes), 0, 0, {});
        const label = form.name + " " + op + " " + target + " CF-in=" + carry;
        for (const [mode, state] of [["source", sourceState], ["binary", binaryState]]) {
          check(state && state.error === undefined, label + " " + mode + " execution");
          for (const flag of ["CF", "PF", "AF", "ZF", "SF", "OF"])
            equal(state.flags[flag], expected[flag], label + " " + mode + " " + flag);
          if (isMemory) {
            const address = physical(state.reg.DS, 0x0200);
            const actual = state.mem[address] |
              (bits === 16 ? state.mem[(address + 1) & 0xFFFFF] << 8 : 0);
            equal(actual, op === "CMP" ? initial : expected.result,
              label + " " + mode + " memory writeback/preservation");
          } else {
            const reg = target === "AL" ? "AX" : target === "CL" ? "CX"
              : target === "AX" ? "AX" : "CX";
            const actual = bits === 8 ? state.reg[reg] & 0xFF : state.reg[reg];
            equal(actual, op === "CMP" ? initial : expected.result,
              label + " " + mode + " register writeback/preservation");
            if (bits === 8 && target === "AL")
              equal(state.reg.AX & 0xFF00, 0x1000, label + " " + mode + " high byte preserved");
          }
          equal(state.reg.SI, 0x0200, label + " " + mode + " address register");
        }
        cases++;
      }
    }
  }
}
check(cases === 4 * 5 * 2 * 3, "all immediate forms, operations, carry states and target classes executed");
console.log("ALU immediate execution matrix: " + cases +
  " programs; 80h byte, 81h word, and 83h sign-extended immediate forms.");
console.log("Both source and binary paths checked against independent result and CF/PF/AF/ZF/SF/OF equations.");
console.log("Coverage includes AL/AX accumulator, CL/CX general registers, and direct memory through SI; CMP preservation and both incoming-CF states.");
console.log("Assertions: " + assertions + " passed.");
