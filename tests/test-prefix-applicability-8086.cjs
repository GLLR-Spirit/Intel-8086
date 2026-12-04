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
const injection = "\nglobalThis.__testPrefixApi = {" +
  "\n assemble: s => assembleProgram(s)," +
  "\n disassemble: b => disassembleBytes(b)," +
  "\n execute: s => executeAll(s)," +
  "\n binary: b => executeBinary(b, 0, 0, {})" +
  "\n};\n})();\n";
const instrumented = match[1].replace(/\n\}\)\(\);\s*$/, injection);
assert.notEqual(instrumented, match[1], "test API injection point must exist");
vm.runInContext(instrumented, context, { timeout: 30000 });
const api = context.__testPrefixApi;
assert.ok(api);

const segments = [
  { name: "ES", prefix: 0x26, value: 0x2000 },
  { name: "CS", prefix: 0x2E, value: 0x0000 },
  { name: "SS", prefix: 0x36, value: 0x3000 },
  { name: "DS", prefix: 0x3E, value: 0x1000 }
];
let assertions = 0;
function check(ok, message) { assert.ok(ok, message); assertions++; }
function equal(actual, expected, message) { assert.equal(actual, expected, message); assertions++; }
function physical(segment, offset) {
  return (((segment & 0xFFFF) << 4) + (offset & 0xFFFF)) & 0xFFFFF;
}
function parity8(value) {
  let ones = 0;
  for (let bit = 0; bit < 8; bit++) ones += (value >> bit) & 1;
  return Number(ones % 2 === 0);
}
function expectedFlags(value, bits) {
  const mask = bits === 8 ? 0xFF : 0xFFFF;
  const result = value & mask;
  return {
    CF: 0, OF: 0, PF: parity8(result & 0xFF),
    ZF: Number(result === 0),
    SF: Number((result & (bits === 8 ? 0x80 : 0x8000)) !== 0)
  };
}

let programs = 0;
for (const bits of [8, 16]) {
  for (const seg of segments) {
    const vectors = bits === 8
      ? [[0xF0, 0x0F], [0x80, 0x80], [0x55, 0xAA]]
      : [[0xF00F, 0x0FF0], [0x8000, 0x8000], [0x55AA, 0xAA55]];
    for (const [memoryValue, mask] of vectors) {
      const width = bits === 8 ? "BYTE" : "WORD";
      const source = [
        "MOV AX, 1000h", "MOV DS, AX",
        "MOV AX, 2000h", "MOV ES, AX",
        "MOV AX, 3000h", "MOV SS, AX",
        "MOV BX, 0200h",
        "MOV " + width + " PTR " + seg.name + ":[BX], " + memoryValue.toString(16) + "h",
        "MOV " + (bits === 8 ? "CL" : "CX") + ", " + mask.toString(16) + "h",
        "STC", seg.name + ":",
        "TEST " + width + " PTR [BX], " + (bits === 8 ? "CL" : "CX"),
        "HLT"
      ].join("\n");
      const assembled = api.assemble(source);
      check(assembled && assembled.bytes && assembled.bytes.length, "TEST assembles: " + bits + " " + seg.name);
      const bytes = Array.from(assembled.bytes);
      const prefixPresent = bytes.includes(seg.prefix);
      if (seg.name === "DS") check(!prefixPresent, "redundant DS override may be canonicalized away");
      else check(prefixPresent, seg.name + " override encoded");
      const decoded = api.disassemble(bytes);
      check(decoded.rows.some(row => row.instruction.includes("TEST")), "TEST disassembles");
      if (seg.name !== "DS")
        check(decoded.rows.some(row => row.instruction.includes(seg.name + ":")), seg.name + " override retained");

      for (const [mode, state] of [["source", api.execute(source)], ["binary", api.binary(bytes)]]) {
        check(state && state.error === undefined, bits + " " + seg.name + " " + mode + " executes");
        const address = physical(seg.value, 0x0200);
        for (const [flag, expected] of Object.entries(expectedFlags(memoryValue & mask, bits)))
          equal(state.flags[flag], expected, mode + " " + seg.name + " " + flag);
        equal(state.mem[address], memoryValue & 0xFF, mode + " memory low byte unchanged");
        if (bits === 16) equal(state.mem[address + 1], (memoryValue >> 8) & 0xFF, mode + " memory high byte unchanged");
        equal(state.reg.BX, 0x0200, mode + " BX unchanged");
        equal(state.reg.CX, mask, mode + " CX unchanged");
      }
      programs++;
    }
  }
}
check(programs === 24, "24 TEST memory-prefix programs");

for (const invalid of [
  "REP\nTEST AX, BX", "REPE\nTEST BYTE PTR [BX], CL",
  "REPNE\nTEST WORD PTR [BX], CX"
]) {
  let rejected = false;
  try { api.assemble(invalid); } catch (_) { rejected = true; }
  check(rejected, "invalid prefix rejected: " + invalid.replace(/\n/g, " / "));
}
for (const legal of [
  "MOV BX, 0100h\nLOCK\nADD BYTE PTR [BX], CL",
  "MOV BX, 0100h\nLOCK\nXCHG WORD PTR [BX], AX",
  "MOV BX, 0100h\nLOCK\nXCHG AX, WORD PTR [BX]",
  "MOV BX, 0100h\nLOCK\nINC WORD PTR [BX]",
  "MOV BX, 0100h\nLOCK\nTEST BYTE PTR [BX], CL",
  "LOCK\nTEST AX, BX",
  "LOCK REP MOVSB"
]) {
  const assembled = api.assemble(legal);
  check(assembled && assembled.bytes && Array.from(assembled.bytes).includes(0xF0), "legal LOCK memory form encodes F0h: " + legal.split("\n")[2]);
}
console.log("8086 TEST prefix applicability: " + programs + " source/binary memory programs.");
console.log("Segment overrides, memory/register preservation, and CF/OF/PF/ZF/SF checked; AF excluded as undefined.");
console.log("REP rejected for TEST; LOCK accepted with TEST and repeated MOVSB on 8086. Assertions: " + assertions + " passed.");


// LOCK TEST must be more than syntactically accepted: verify exact prefix order,
// disassembly, flag effects, and operand preservation through source and binary.
const lockedMemorySource = [
  "MOV AX, 1000h", "MOV DS, AX", "MOV BX, 0100h",
  "MOV BYTE PTR [BX], 0F0h", "MOV CL, 0Fh",
  "LOCK", "TEST BYTE PTR [BX], CL", "HLT"
].join("\n");
const lockedMemoryBytes = Array.from(api.assemble(lockedMemorySource).bytes);
const lockedMemoryAt = lockedMemoryBytes.findIndex((byte, index) =>
  byte === 0xF0 && lockedMemoryBytes[index + 1] === 0x84);
check(lockedMemoryAt >= 0, "LOCK TEST memory encoding begins F0 84");
const lockedMemoryInstruction = lockedMemoryBytes.slice(lockedMemoryAt, lockedMemoryAt + 3);
equal(lockedMemoryInstruction[0], 0xF0, "LOCK TEST prefix byte");
equal(lockedMemoryInstruction[1], 0x84, "TEST byte r/m,reg opcode");
const lockedMemoryDecoded = api.disassemble(lockedMemoryInstruction);
check(lockedMemoryDecoded.rows.some(row => row.instruction === "LOCK TEST BYTE PTR [BX], CL"),
  "LOCK TEST memory disassembly preserves prefix and operands");
for (const [mode, state] of [
  ["source", api.execute(lockedMemorySource)],
  ["binary", api.binary(lockedMemoryBytes)]
]) {
  check(state && state.error === undefined, "LOCK TEST memory " + mode + " executes");
  equal(state.mem[physical(0x1000, 0x0100)], 0xF0, "LOCK TEST memory " + mode + " does not write back");
  equal(state.reg.BX, 0x0100, "LOCK TEST memory " + mode + " preserves BX");
  equal(state.reg.CX, 0x000F, "LOCK TEST memory " + mode + " preserves CX");
  for (const [flag, expected] of Object.entries(expectedFlags(0xF0 & 0x0F, 8)))
    equal(state.flags[flag], expected, "LOCK TEST memory " + mode + " " + flag);
}

const lockedRegisterSource = [
  "MOV AX, 0F0F0h", "MOV BX, 00F0Fh",
  "LOCK", "TEST AX, BX", "HLT"
].join("\n");
const lockedRegisterBytes = Array.from(api.assemble(lockedRegisterSource).bytes);
const lockedRegisterAt = lockedRegisterBytes.findIndex((byte, index) =>
  byte === 0xF0 && lockedRegisterBytes[index + 1] === 0x85);
check(lockedRegisterAt >= 0, "LOCK TEST register encoding begins F0 85");
const lockedRegisterInstruction = lockedRegisterBytes.slice(lockedRegisterAt, lockedRegisterAt + 3);
equal(lockedRegisterInstruction[2], 0xD8, "TEST AX,BX ModR/M encoding");
const lockedRegisterDecoded = api.disassemble(lockedRegisterInstruction);
check(lockedRegisterDecoded.rows.some(row => row.instruction === "LOCK TEST AX, BX"),
  "LOCK TEST register disassembly preserves prefix and operands");
for (const [mode, state] of [
  ["source", api.execute(lockedRegisterSource)],
  ["binary", api.binary(lockedRegisterBytes)]
]) {
  check(state && state.error === undefined, "LOCK TEST register " + mode + " executes");
  equal(state.reg.AX, 0xF0F0, "LOCK TEST register " + mode + " preserves AX");
  equal(state.reg.BX, 0x0F0F, "LOCK TEST register " + mode + " preserves BX");
  for (const [flag, expected] of Object.entries(expectedFlags(0, 16)))
    equal(state.flags[flag], expected, "LOCK TEST register " + mode + " " + flag);
}
console.log("LOCK TEST memory/register forms: exact encoding, disassembly, source/binary semantics, flags and operand preservation passed.");


// LOCK is an 8086 instruction prefix, not an assembler-side RMW whitelist.
// Compare representative instruction classes with and without LOCK. The
// software model intentionally does not emulate the physical LOCK# bus signal.
const lockEquivalenceCases = [
  "MOV AX, BX",
  "ADD AX, BX",
  "CMP AX, BX",
  "TEST AX, BX",
  "INC AX",
  "NOT AX",
  "SHL AX, CL",
  "PUSH AX",
  "NOP",
  "CLC",
  "MOVSB"
];
for (const instruction of lockEquivalenceCases) {
  const setup = [
    "MOV AX, 1234h", "MOV BX, 0003h", "MOV CX, 0001h",
    "MOV SI, 0100h", "MOV DI, 0200h",
    "MOV AX, 2000h", "MOV DS, AX",
    "MOV AX, 3000h", "MOV ES, AX",
    "MOV BYTE PTR DS:[0100h], 5Ah",
    "MOV BYTE PTR ES:[0200h], 00h"
  ];
  const plainSource = [...setup, instruction, "HLT"].join("\n");
  const lockedSource = [...setup, "LOCK", instruction, "HLT"].join("\n");
  const plainBytes = Array.from(api.assemble(plainSource).bytes);
  const lockedBytes = Array.from(api.assemble(lockedSource).bytes);
  const lockedDecoded = api.disassemble(lockedBytes);
  check(lockedDecoded.rows.some(row =>
    row.instruction.startsWith("LOCK " + instruction.split(/[ \\t]/)[0])),
    "LOCK prefix disassembles before " + instruction);
  for (const [mode, plainState, lockedState] of [
    ["source", api.execute(plainSource), api.execute(lockedSource)],
    ["binary", api.binary(plainBytes), api.binary(lockedBytes)]
  ]) {
    check(plainState && plainState.error === undefined, instruction + " plain " + mode + " executes");
    check(lockedState && lockedState.error === undefined, instruction + " LOCK " + mode + " executes");
    for (const register of Object.keys(plainState.reg)) {
      if (register !== "IP")
        equal(lockedState.reg[register], plainState.reg[register],
          "LOCK " + instruction + " " + mode + " preserves " + register + " semantics");
    }
    for (const flag of Object.keys(plainState.flags))
      equal(lockedState.flags[flag], plainState.flags[flag],
        "LOCK " + instruction + " " + mode + " preserves " + flag + " semantics");
    check(lockedState.mem.length === plainState.mem.length,
      "LOCK " + instruction + " " + mode + " memory size unchanged");
    for (let address = 0; address < plainState.mem.length; address++)
      if (lockedState.mem[address] !== plainState.mem[address])
        assert.fail("LOCK " + instruction + " " + mode + " changed memory at " + address);
    assertions++;
  }
}
console.log("LOCK prefix differential audit: " + lockEquivalenceCases.length +
  " instruction classes compared with and without LOCK through source and binary execution.");
