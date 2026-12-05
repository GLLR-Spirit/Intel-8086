const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");

const html = fs.readFileSync("index.html", "utf8");
const match = html.match(/<script>([\\s\\S]*?)<\\/script>/);
assert.ok(match, "Application script must exist");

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
const injection = "\\nglobalThis.__8086InterruptStackWrapApi = {" +
  "\\n executeBinary: (bytes, cs, ip, state) => executeBinary(bytes, cs, ip, state)," +
  "\\n disassemble: bytes => disassembleBytes(bytes)" +
  "\\n};\\n})();\\n";
const instrumented = match[1].replace(/\\n\\}\\)\\(\\);\\s*$/, injection);
assert.notEqual(instrumented, match[1], "API injection point must exist");
vm.runInContext(instrumented, context, { timeout: 15000 });
const api = context.__8086InterruptStackWrapApi;
assert.ok(api, "Interrupt stack test API must be exposed");

let passed = 0;
let failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log("PASS " + name); }
  catch (error) { failed++; console.error("FAIL " + name + ": " + error.stack); }
}

const code = [0xCD, 0x30, 0xF4, 0x9C, 0x5B, 0xCF];
// INT 30h -> handler at 0103h; PUSHF/POP BX observes the handler FLAGS,
// IRET restores the caller, and HLT resumes at 0102h.
const decoded = api.disassemble(code);
assert.deepEqual(Array.from(decoded.rows, row => row.instruction),
  ["INT 30h", "HLT", "PUSHF", "POP BX", "IRET"]);

const initialFlags = { CF: 1, PF: 1, AF: 1, ZF: 0, SF: 1, TF: 1, IF: 1, DF: 1, OF: 1 };
const expectedFlags = { ...initialFlags };
function runBoundary(label, ss, sp) {
  const vector = 0x30 * 4;
  const mem = {
    [vector]: 0x03, [vector + 1]: 0x01,
    [vector + 2]: 0x00, [vector + 3]: 0x10
  };
  const state = api.executeBinary(code, 0x1000, 0x0100, {
    reg: { SS: ss, SP: sp },
    flags: initialFlags,
    mem
  });
  assert.ok(!state.error, state.error || label + " execution failed");
  assert.equal(state.reg.BX & 0x0300, 0,
    label + " handler must observe IF=TF=0");
  assert.equal(state.reg.CS, 0x1000, label + " IRET must restore CS");
  assert.equal(state.reg.IP, 0x0103, label + " execution must resume at HLT and advance IP");
  assert.equal(state.reg.SS, ss, label + " SS must remain unchanged");
  assert.equal(state.reg.SP, sp, label + " IRET must restore wrapped SP");
  assert.equal(state.stack.length, 0, label + " interrupt frame must be consumed");
  for (const flag of Object.keys(expectedFlags)) {
    assert.equal(state.flags[flag], expectedFlags[flag], label + " restored " + flag);
  }
}
test("INT/IRET wraps SP=0001h and wraps physical 20-bit stack address with SS=FFFFh", () => {
  runBoundary("SS:SP=FFFF:0001", 0xFFFF, 0x0001);
});
test("INT/IRET wraps SP=0000h in a non-wrapping physical segment", () => {
  runBoundary("SS:SP=2000:0000", 0x2000, 0x0000);
});

console.log("8086 INT/IRET stack-wrap audit: " + passed + " passed, " + failed + " failed.");
console.log("Scope: 16-bit SP wrap, 20-bit physical address wrap, handler FLAGS visibility, and IRET restoration.");
if (failed) process.exit(1);
