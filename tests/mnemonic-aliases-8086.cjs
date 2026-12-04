const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");

const html = fs.readFileSync("index.html", "utf8");
const match = html.match(/<script>([\s\S]*?)<\/script>/);
assert.ok(match, "Inline application script must exist");

const elements = new Map();
function element(id) {
  if (!elements.has(id)) elements.set(id, {id,value:"",textContent:"",innerHTML:"",className:"",dataset:{},onclick:null,oninput:null,onchange:null});
  return elements.get(id);
}
const context = {
  document: {getElementById: element, querySelectorAll: () => []},
  localStorage: {getItem: () => null, setItem: () => {}, removeItem: () => {}},
  console
};
vm.createContext(context);
const injection = "\nglobalThis.__8086AliasApi = { assemble: s => assembleProgram(s), disassemble: b => disassembleBytes(b), execute: s => executeAll(s), executeBinary: (b,cs,ip,state) => executeBinary(b,cs,ip,state) };\n})();\n";
const instrumented = match[1].replace(/\n\}\)\(\);\s*$/, injection);
assert.notEqual(instrumented, match[1], "API injection point");
vm.runInContext(instrumented, context, {timeout: 30000});
const api = context.__8086AliasApi;

let passed = 0;
let failed = 0;
const counts = {conditional: 0, loop: 0, shift: 0, repeat: 0};

function test(name, fn) {
  try { fn(); passed++; }
  catch (error) { failed++; console.error("FAIL " + name + ": " + error.message); }
}
function assemble(source) {
  const result = api.assemble(source);
  assert.ok(result && Array.isArray(Array.from(result.bytes)), "assembler returned no byte stream");
  return Array.from(result.bytes);
}
function disassemble(bytes) {
  const result = api.disassemble(bytes);
  assert.ok(result && result.rows && result.rows.length > 0, "disassembler returned no rows");
  return result.rows.map(row => row.instruction);
}
function execute(source) {
  const result = api.execute(source);
  assert.equal(result.error, undefined, result.error || "source execution failed");
  return result;
}
function executeBoth(source, label) {
  const bytes = assemble(source);
  const states = [
    ["source", execute(source)],
    ["binary", api.executeBinary(bytes, 0, 0, {})]
  ];
  for (const [mode, state] of states) {
    assert.equal(state.error, undefined, label + " " + mode + ": " + (state.error || ""));
  }
  return states.map(([, state]) => state);
}
function sameState(a, b, label) {
  for (const reg of ["AX","BX","CX","DX","SP","BP","SI","DI","CS","DS","ES","SS","IP"])
    assert.equal(a.reg[reg], b.reg[reg], label + " " + reg);
  for (const flag of ["CF","PF","AF","ZF","SF","TF","IF","DF","OF"])
    assert.equal(a.flags[flag], b.flags[flag], label + " " + flag);
  assert.deepEqual(Array.from(a.stack || []), Array.from(b.stack || []), label + " stack");
}

// Intel conditional-jump aliases: every spelling must assemble to the same
// short opcode and displacement as its canonical mnemonic.
const conditionalAliases = [
  ["JB", ["JC", "JNAE"], 0x72],
  ["JAE", ["JNB", "JNC"], 0x73],
  ["JE", ["JZ"], 0x74],
  ["JNE", ["JNZ"], 0x75],
  ["JBE", ["JNA"], 0x76],
  ["JA", ["JNBE"], 0x77],
  ["JP", ["JPE"], 0x7A],
  ["JNP", ["JPO"], 0x7B],
  ["JL", ["JNGE"], 0x7C],
  ["JGE", ["JNL"], 0x7D],
  ["JLE", ["JNG"], 0x7E],
  ["JG", ["JNLE"], 0x7F]
];
for (const [canonical, aliases, opcode] of conditionalAliases) {
  const expected = [opcode, 0x00];
  test(canonical + " canonical opcode reference", () => {
    assert.deepEqual(assemble(canonical + " TARGET\nTARGET: HLT").slice(0, 2), expected);
  });
  for (const alias of aliases) {
    test(alias + " encodes identically to " + canonical, () => {
      const actual = assemble(alias + " TARGET\nTARGET: HLT").slice(0, 2);
      assert.deepEqual(actual, expected);
      assert.deepEqual(actual, assemble(canonical + " TARGET\nTARGET: HLT").slice(0, 2));
      const decoded = disassemble(actual);
      assert.equal(decoded.length, 1);
      assert.ok(decoded[0].startsWith(canonical + " ") || decoded[0] === canonical,
        "unexpected canonical decode for " + alias + ": " + decoded[0]);
    });
    counts.conditional++;
  }
}

// LOOPZ/LOOPNZ aliases must share E1/E0 encodings with LOOPE/LOOPNE.
for (const [canonical, alias, opcode] of [
  ["LOOPE", "LOOPZ", 0xE1],
  ["LOOPNE", "LOOPNZ", 0xE0]
]) {
  test(alias + " encodes identically to " + canonical, () => {
    const actual = assemble(alias + " TARGET\nTARGET: HLT").slice(0, 2);
    assert.deepEqual(actual, [opcode, 0x00]);
    assert.deepEqual(actual, assemble(canonical + " TARGET\nTARGET: HLT").slice(0, 2));
  });
  counts.loop++;
}

// SAL is the documented synonym of SHL (D0/D1/D2/D3 group encodings).
for (const [source, expected] of [
  ["SAL AL, 1", [0xD0, 0xE0]],
  ["SAL AX, 1", [0xD1, 0xE0]],
  ["SAL BL, CL", [0xD2, 0xE3]],
  ["SAL BX, CL", [0xD3, 0xE3]]
]) {
  test(source + " assembles as SHL", () => {
    const actual = assemble(source);
    assert.deepEqual(actual, expected);
    const canonical = source.replace(/^SAL/, "SHL");
    assert.deepEqual(actual, assemble(canonical));
  });
  counts.shift++;
}

// REPZ/REPNZ are spelling aliases for REPE/REPNE on string comparisons.
// Compare source and binary execution with the canonical spelling.
for (const [alias, canonical, body] of [
  ["REPZ", "REPE", ["MOV CX, 3", "MOV SI, 0100h", "MOV DI, 0200h", "MOV BYTE PTR [0100h], 11h", "MOV BYTE PTR [0101h], 22h", "MOV BYTE PTR [0102h], 33h", "MOV BYTE PTR ES:[0200h], 11h", "MOV BYTE PTR ES:[0201h], 99h", "MOV BYTE PTR ES:[0202h], 33h", "CMPSB"]],
  ["REPNZ", "REPNE", ["MOV CX, 3", "MOV SI, 0100h", "MOV DI, 0200h", "MOV BYTE PTR [0100h], 11h", "MOV BYTE PTR [0101h], 22h", "MOV BYTE PTR [0102h], 33h", "MOV BYTE PTR ES:[0200h], 99h", "MOV BYTE PTR ES:[0201h], 22h", "MOV BYTE PTR ES:[0202h], 33h", "SCASB"]]
]) {
  const prefixSource = body.slice(0, -1).concat([alias + " " + body[body.length - 1], "HLT"]).join("\n");
  const prefixCanonical = body.slice(0, -1).concat([canonical + " " + body[body.length - 1], "HLT"]).join("\n");
  test(alias + " and " + canonical + " assemble identically", () => {
    assert.deepEqual(assemble(prefixSource), assemble(prefixCanonical));
  });
  test(alias + " and " + canonical + " preserve identical source/binary semantics", () => {
    const a = executeBoth(prefixSource, alias);
    const b = executeBoth(prefixCanonical, canonical);
    sameState(a[0], b[0], alias + " source/canonical");
    sameState(a[1], b[1], alias + " binary/canonical");
    sameState(a[0], a[1], alias + " source/binary");
  });
  counts.repeat += 2;
}

console.log("Alias Jcc : " + counts.conditional + " variantes vérifiées.");
console.log("Alias LOOP : " + counts.loop + " variantes vérifiées.");
console.log("Alias SAL : " + counts.shift + " formes vérifiées.");
console.log("Alias REPZ/REPNZ : " + counts.repeat + " contrôles vérifiés.");
console.log("Audit des alias 8086 : " + passed + " réussites, " + failed + " échecs.");
if (failed) process.exit(1);
