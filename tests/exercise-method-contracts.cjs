const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");

const html = fs.readFileSync("index.html", "utf8");
const match = html.match(/<script>([\\s\\S]*?)<\\/script>/);
assert.ok(match, "Inline application script must exist");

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
const injection = [
  "globalThis.__methodContractApi = { exercises, executeAll, exerciseMethodSatisfied };",
  "})();"
].join("\\n");
const instrumented = match[1].replace(/\\}\\)\\(\\);\\s*$/, injection);
assert.notEqual(instrumented, match[1], "Application closure injection point must exist");
vm.runInNewContext(instrumented, context, { timeout: 30000 });
const api = context.__methodContractApi;
assert.ok(api, "Exercise method API must be exposed");

function run(metadata, trace) {
  const index = api.exercises.length;
  api.exercises.push(["__contract_fixture__", "", "", () => true, { solution: "" }, metadata]);
  try { return api.exerciseMethodSatisfied(index, { instructionTrace: trace }); }
  finally { api.exercises.pop(); }
}
const trace = [
  { op: "MOV", args: ["AX", "1"] },
  { op: "CMP", args: ["AX", "BX"] },
  { op: "JG", args: ["POSITIVE"] },
  { op: "ADD", args: ["AX", "BX"] }
];
assert.equal(run({ requiredOperandSequences: [[
  { op: "MOV", args: ["AX", "1"] },
  { op: "CMP", args: ["AX", "BX"] }
]] }, trace), true, "Ordered operand sequence should pass");
assert.equal(run({ requiredOperandSequences: [[
  { op: "CMP", args: ["AX", "BX"] },
  { op: "MOV", args: ["AX", "1"] }
]] }, trace), false, "Reversed operand sequence must fail");
assert.equal(run({ requiredOneOfOperandSequences: [[
  [{ op: "JLE", args: ["END"] }],
  [{ op: "JG", args: ["POSITIVE"] }]
]] }, trace), true, "One accepted alternative should pass");
assert.equal(run({ requiredAnyOps: [["JE", "JZ", "JG"]] }, trace), true, "One required alternative opcode should pass");
assert.equal(run({ requiredAnyOps: [["JE", "JZ"]] }, trace), false, "Missing alternative opcode must fail");
assert.equal(run({ forbiddenOperands: [{ op: "ADD", args: ["AX", "BX"] }] }, trace), false, "Forbidden operand form must fail");
assert.equal(run({ forbiddenOps: ["ADD"] }, trace), false, "Forbidden opcode must fail");
assert.equal(run({ requiredOperandCounts: [{ op: "ADD", args: ["AX", "BX"], count: 1 }] }, trace), true, "Exact operand count should pass");
assert.equal(run({ requiredOperandCounts: [{ op: "ADD", args: ["AX", "BX"], count: 2 }] }, trace), false, "Incorrect operand count must fail");

let checked = 0;
for (let index = 0; index < api.exercises.length; index++) {
  const exercise = api.exercises[index];
  if (!exercise[5]) continue;
  const result = api.executeAll(exercise[4].solution);
  assert.ok(!result.error, exercise[0] + " reference solution must execute");
  assert.equal(exercise[3](result), true, exercise[0] + " result oracle must pass");
  assert.equal(api.exerciseMethodSatisfied(index, result), true, exercise[0] + " method contract must pass");
  checked++;
}
assert.ok(checked > 0, "At least one real exercise method contract must be checked");
console.log("Exercise method contracts: ordered sequences, alternatives, forbidden forms, exact counts and " + checked + " reference solutions passed.");
