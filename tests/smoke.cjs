const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");

const html = fs.readFileSync("index.html", "utf8");
const match = html.match(/<script>([\s\S]*?)<\/script>/);
assert.ok(match, "Inline application script must exist");

const elements = new Map();
function element(id) {
  if (!elements.has(id)) {
    elements.set(id, {
      id, value: "", textContent: "", innerHTML: "", className: "",
      dataset: {}, onclick: null, oninput: null, onchange: null
    });
  }
  return elements.get(id);
}
const document = {
  getElementById: element,
  querySelectorAll: () => []
};
const localStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {}
};

vm.runInNewContext(match[1], { document, localStorage }, { timeout: 3000 });
const run = element("runSelfTests");
assert.equal(typeof run.onclick, "function", "Self-test button must be wired");
run.onclick();

const summary = element("testSummary").textContent;
const results = element("testResults").textContent;
console.log(summary);
console.log(results);
const summaryMatch = summary.match(/^(\d+)\/(\d+) tests réussis$/);
assert.ok(summaryMatch, "Self-test summary must be readable: " + summary);
assert.equal(Number(summaryMatch[1]), Number(summaryMatch[2]), "All simulator self-tests must pass: " + summary);
assert.ok(!results.includes("FAIL"), "No self-test should fail");
const instructionGrid = element("instructionGrid").innerHTML;
assert.ok(instructionGrid.includes("Fiche technique détaillée"), "Instruction cards must expose technical details");
assert.ok(instructionGrid.includes("Prise en charge dans Intel 8086 Lab"), "Instruction cards must state simulator/assembler/disassembler support");
const instructionSearch = element("searchInstruction");
instructionSearch.value = "8Eh";
instructionSearch.oninput();
assert.ok(element("instructionCount").textContent.startsWith("1 entrée(s)"), "Opcode search must find the MOV segment-register form");
instructionSearch.value = "";
instructionSearch.oninput();
const categoryFilter = element("filterCategory");
categoryFilter.value = "Chaînes";
categoryFilter.onchange();
assert.ok(element("instructionCount").textContent.startsWith("6 entrée(s)"), "Category filter must find the string instruction family");
categoryFilter.value = "";
categoryFilter.onchange();
instructionSearch.value = "ADC";
instructionSearch.oninput();
assert.ok(element("instructionGrid").innerHTML.includes("ADC") && !element("instructionGrid").innerHTML.includes("Simulateur : Non pris en charge"), "ADC must not be advertised as unsupported");
instructionSearch.value = "SBB";
instructionSearch.oninput();
assert.ok(element("instructionGrid").innerHTML.includes("SBB") && !element("instructionGrid").innerHTML.includes("Simulateur : Non pris en charge"), "SBB must not be advertised as unsupported");

const numberInput = element("number");
const baseInput = element("base");
numberInput.value = "0xFFFF";
baseInput.value = "16";
numberInput.oninput();
assert.equal(element("dec").textContent, "65535", "Hexadecimal prefix must be accepted");
assert.equal(element("bin").textContent, "1111111111111111", "Converter must display all 16 bits");
assert.equal(element("hex").textContent, "FFFF", "Converter must display four hexadecimal digits");
numberInput.value = "10000";
numberInput.oninput();
assert.equal(element("dec").textContent, "—", "Values above the 16-bit unsigned range must be rejected");
numberInput.value = "42";
baseInput.value = "10";
numberInput.oninput();

assert.equal(typeof element("addressSegment").oninput, "function", "Physical-address calculator must be wired");
element("addressSegment").value = "1234";
element("addressOffset").value = "0010";
element("addressOffset").oninput();
assert.equal(element("physicalAddress").textContent, "12350h", "1234:0010 must resolve to 12350h");
element("addressSegment").value = "FFFF";
element("addressOffset").value = "FFFF";
element("addressOffset").oninput();
assert.equal(element("physicalAddress").textContent, "0FFEFh", "Physical address must wrap to 20 bits");

assert.equal(typeof element("asciiSearch").oninput, "function", "ASCII search must be wired");
assert.equal((element("asciiRows").innerHTML.match(/<tr>/g) || []).length, 128, "ASCII table must initially expose all 128 standard ASCII codes");
element("asciiSearch").value = "41h";
element("asciiSearch").oninput();
assert.equal((element("asciiRows").innerHTML.match(/<tr>/g) || []).length, 1, "ASCII search must find a hexadecimal code");
assert.ok(element("asciiRows").innerHTML.includes(">A</td>"), "ASCII code 41h must resolve to A");
element("asciiSearch").value = "LF";
element("asciiSearch").oninput();
assert.equal((element("asciiRows").innerHTML.match(/<tr>/g) || []).length, 1, "ASCII control names must be searchable");
assert.ok(element("asciiRows").innerHTML.includes("Saut de ligne"), "LF must be described as line feed");
