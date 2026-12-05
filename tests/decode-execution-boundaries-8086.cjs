const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");

const html = fs.readFileSync("index.html", "utf8");
const match = html.match(/<script>([\\s\\S]*?)<\\/script>/);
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
const injection = "\nglobalThis.__decodeBoundaryApi = {" +
  "\n decode: bytes => disassembleBytes(bytes, 1)," +
  "\n execute: (bytes, cs, ip, initialState) => executeBinary(bytes, cs, ip, initialState)" +
  "\n};\n})();\n";
const instrumented = match[1].replace(/\\n\\}\\)\\(\\);\\s*$/, injection);
assert.notEqual(instrumented, match[1], "test API injection point must exist");
vm.runInContext(instrumented, context, { timeout: 30000 });
const api = context.__decodeBoundaryApi;
assert.ok(api, "decode/execution API must be exposed");

let assertions = 0;
function check(condition, message) { assert.ok(condition, message); assertions++; }
function equal(actual, expected, message) { assert.equal(actual, expected, message); assertions++; }
function physical(segment, offset) { return (((segment & 0xFFFF) << 4) + (offset & 0xFFFF)) & 0xFFFFF; }

// Every incomplete encoding must fail consistently in the decoder and in the
// dynamic fetch/decode/execute path. No missing byte may be silently invented.
const truncated = [
  { name: "word immediate", bytes: [0xB8, 0x34] },
  { name: "ModR/M byte", bytes: [0x8B] },
  { name: "16-bit direct displacement", bytes: [0x8B, 0x06, 0x34] },
  { name: "word immediate after ModR/M", bytes: [0xC7, 0x06, 0x34, 0x12, 0x78] },
  { name: "isolated segment prefix", bytes: [0x2E] },
  { name: "isolated repeat prefix", bytes: [0xF3] },
  { name: "isolated LOCK prefix", bytes: [0xF0] }
];
for (const vector of truncated) {
  let decodeError = null;
  try { api.decode(vector.bytes); } catch (error) { decodeError = error; }
  check(decodeError && /Flux tronqué|Préfixe isolé/.test(decodeError.message),
    vector.name + ": disassembler must report incomplete input");
  const execution = api.execute(vector.bytes, 0x6000, 0x0100);
  check(execution && execution.error && /Flux tronqué|Préfixe isolé/.test(execution.error),
    vector.name + ": binary execution must reject incomplete input");
}

// A valid combined segment+REP prefix sequence must remain one decoded
// instruction and must execute with SS as the source segment for MOVSB.
const repeated = [0x36, 0xF3, 0xA4, 0xF4];
const decodedRepeat = api.decode(repeated);
equal(decodedRepeat.rows[0].size, 3, "combined prefix instruction byte length");
equal(decodedRepeat.rows[0].bytes.join(","), "54,243,164", "combined prefix byte order");
check(/REP MOVSB/.test(decodedRepeat.rows[0].instruction), "combined prefix mnemonic retained");
const repeatState = api.execute(repeated, 0x6100, 0x0200, {
  reg: { SS: 0x3000, DS: 0x1000, ES: 0x2000, SI: 0x0010, DI: 0x0020, CX: 2 },
  mem: {
    [physical(0x3000, 0x0010)]: 0x41,
    [physical(0x3000, 0x0011)]: 0x42,
    [physical(0x1000, 0x0010)]: 0x11,
    [physical(0x1000, 0x0011)]: 0x22
  }
});
check(!repeatState.error, "SS:REP MOVSB executes");
equal(repeatState.mem[physical(0x2000, 0x0020)], 0x41, "first byte read from SS");
equal(repeatState.mem[physical(0x2000, 0x0021)], 0x42, "second byte read from SS");
equal(repeatState.reg.CX, 0, "REP consumes CX");
equal(repeatState.reg.SI, 0x0012, "REP advances SI");
equal(repeatState.reg.DI, 0x0022, "REP advances DI");

// The instruction begins at FFFEh: segment prefix, opcode, and displacement
// cross the 16-bit IP boundary. Decode and execution must agree on the bytes.
const crossing = [0x36, 0xA1, 0x10, 0x00, 0xF4];
const decodedCrossing = api.decode(crossing);
equal(decodedCrossing.rows[0].size, 4, "wrapped instruction decode size");
check(/SS:\\[0010h\\]/.test(decodedCrossing.rows[0].instruction), "wrapped decode retains SS override");
const crossingState = api.execute(crossing, 0x1234, 0xFFFE, {
  reg: { SS: 0x3000 },
  mem: {
    [physical(0x3000, 0x0010)]: 0x78,
    [physical(0x3000, 0x0011)]: 0x56
  }
});
check(!crossingState.error, "prefixed instruction executes across IP wrap");
equal(crossingState.reg.AX, 0x5678, "wrapped instruction reads the SS word");
equal(crossingState.reg.IP, 0x0003, "IP wraps after instruction and HLT");
equal(crossingState.reg.CS, 0x1234, "CS remains unchanged");

console.log("Flux binaires tronqués : " + truncated.length + " formes, rejetées par décodage et exécution.");
console.log("Préfixes combinés : SS:REP MOVSB, source SS vérifiée en mémoire.");
console.log("Frontière CS:IP : instruction préfixée traversant FFFFh -> 0000h.");
console.log("Audit cohérence décodage/exécution : " + assertions + " assertions réussies.");
