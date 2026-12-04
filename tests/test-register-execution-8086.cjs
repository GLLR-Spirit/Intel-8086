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
const injection = "\nglobalThis.__testRegisterApi = {" +
  "\n assemble: source => assembleProgram(source)," +
  "\n execute: source => executeAll(source)," +
  "\n binary: bytes => executeBinary(bytes, 0, 0, {})" +
  "\n};\n})();\n";
const instrumented = match[1].replace(/\n\}\)\(\);\s*$/, injection);
assert.notEqual(instrumented, match[1], "test API injection point must exist");
vm.runInContext(instrumented, context, { timeout: 30000 });
const api = context.__testRegisterApi;
assert.ok(api, "TEST register execution API must be exposed");

const REG8 = ["AL", "CL", "DL", "BL", "AH", "CH", "DH", "BH"];
const REG16 = ["AX", "CX", "DX", "BX", "SP", "BP", "SI", "DI"];
const PARENTS = ["AX", "CX", "DX", "BX", "SP", "BP", "SI", "DI"];
const PATTERNS = [
  { AX:0xA5C3, CX:0x5A96, DX:0x8001, BX:0x7F55, SP:0xF00F, BP:0x00FF, SI:0x0F0F, DI:0xAAAA },
  { AX:0x0000, CX:0xFFFF, DX:0x8000, BX:0x7FFF, SP:0x5555, BP:0xAAAA, SI:0x00F0, DI:0x0FF0 },
  { AX:0x1234, CX:0x0F0F, DX:0xF0F0, BX:0x55AA, SP:0x8000, BP:0x0001, SI:0x7FFF, DI:0x0000 }
];

function parity8(value) {
  let ones = 0;
  for (let bit = 0; bit < 8; bit++) ones += (value >> bit) & 1;
  return Number(ones % 2 === 0);
}
function oracle(a, b, bits) {
  const mask = bits === 8 ? 0xFF : 0xFFFF;
  const sign = bits === 8 ? 0x80 : 0x8000;
  const result = (a & b) & mask;
  return {
    result,
    CF: 0,
    OF: 0,
    PF: parity8(result & 0xFF),
    ZF: Number(result === 0),
    SF: Number((result & sign) !== 0)
  };
}
function readRegister(pattern, name, bits) {
  if (bits === 16) return pattern[name];
  const parent = name.length === 2 && (name[1] === "H" || name[1] === "L")
    ? name[0] + "X"
    : null;
  const word = pattern[parent];
  return name.endsWith("H") ? (word >> 8) & 0xFF : word & 0xFF;
}
function hex(value, bits) {
  return value.toString(16).toUpperCase().padStart(bits / 4, "0") + "h";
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

for (const bits of [8, 16]) {
  const regs = bits === 8 ? REG8 : REG16;
  for (let patternIndex = 0; patternIndex < PATTERNS.length; patternIndex++) {
    const pattern = PATTERNS[patternIndex];
    for (let reg = 0; reg < 8; reg++) {
      for (let rm = 0; rm < 8; rm++) {
        const sourceValue = readRegister(pattern, regs[reg], bits);
        const destinationValue = readRegister(pattern, regs[rm], bits);
        const expected = oracle(destinationValue, sourceValue, bits);
        const setup = [
          "MOV DX, 0800h",
          "PUSH DX",
          "POPF",
          "STC",
          ...PARENTS.map(name => "MOV " + name + ", " + hex(pattern[name], 16))
        ];
        const source = [
          ...setup,
          "TEST " + regs[rm] + ", " + regs[reg],
          "HLT"
        ].join("\n");
        const assembled = api.assemble(source);
        check(assembled && assembled.bytes && assembled.bytes.length > 0,
          bits + "-bit TEST " + regs[rm] + ", " + regs[reg] + " assembles");
        const sourceState = api.execute(source);
        const binaryState = api.binary(Array.from(assembled.bytes));
        const label = bits + "-bit TEST " + regs[rm] + ", " + regs[reg] +
          " pattern=" + patternIndex;

        for (const [mode, state] of [["source", sourceState], ["binary", binaryState]]) {
          const current = label + " " + mode;
          check(state && state.error === undefined, current + " execution");
          for (const flag of ["CF", "OF", "PF", "ZF", "SF"])
            equal(state.flags[flag], expected[flag], current + " " + flag);
          for (const parent of PARENTS)
            equal(state.reg[parent], pattern[parent], current + " " + parent + " unchanged");
        }
        programs++;
      }
    }
  }
}

check(programs === 384, "all 8×8 register fields × 2 widths × 3 data patterns executed");
console.log("8086 TEST register-direct execution matrix: " + programs + " programs.");
console.log("Coverage: all 64 ModR/M register-field combinations, byte/word widths, 3 independent register patterns.");
console.log("Each program checked through source and binary execution against an independent AND/FLAGS oracle.");
console.log("All general registers, including the TEST destination and source, verified unchanged.");
console.log("CF/OF/PF/ZF/SF verified; AF intentionally excluded because it is undefined for TEST.");
console.log("Assertions: " + assertions + " passed.");
