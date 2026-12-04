const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");

const html = fs.readFileSync("index.html", "utf8");
const match = html.match(/<script>([\s\S]*?)<\/script>/);
assert.ok(match, "Inline application script must exist");
const elements = new Map();
function element(id) {
  if (!elements.has(id)) elements.set(id, {
    id, value: "", textContent: "", innerHTML: "", className: "",
    style: {}, scrollTop: 0, scrollLeft: 0, selectionStart: 0, selectionEnd: 0,
    onclick: null, oninput: null, onscroll: null, onkeydown: null,
    addEventListener: function () {}, setSelectionRange: function () {}
  });
  return elements.get(id);
}
const injection = [
  "globalThis.__editorSyntax = { highlightEditorLine, refreshEditorChrome };",
  "})();"
].join("\n");
const instrumented = match[1].replace(/\}\)\(\);\s*$/, injection);
assert.notEqual(instrumented, match[1], "Application closure injection point must exist");
const context = {
  document: { getElementById: element, querySelectorAll: () => [] },
  localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  console
};
vm.runInNewContext(instrumented, context, { timeout: 30000 });
const api = context.__editorSyntax;
assert.ok(api, "Editor syntax highlighting API must be exposed");

const highlighted = api.highlightEditorLine("START: MOV AX, 1234h ; <unsafe>");
for (const cls of ["editor-token-label", "editor-token-op", "editor-token-reg", "editor-token-num", "editor-token-comment"]) {
  assert.ok(highlighted.includes(cls), "Expected syntax class " + cls);
}
assert.ok(highlighted.includes("&lt;unsafe&gt;"), "Comments must be HTML-escaped");
assert.ok(!highlighted.includes("<unsafe>"), "Untrusted source must never become markup");

element("code").value = "MOV AX, 1\nADD AX, 2\nHLT";
api.refreshEditorChrome();
assert.equal(element("editorGutter").textContent, "1\n2\n3", "Line numbers must track source lines");
assert.ok(element("editorHighlight").innerHTML.includes("editor-token-op"), "The visible overlay must refresh on edits");
assert.ok(element("editorMetrics").textContent.includes("3 instruction(s)"), "Instruction statistics must be updated");
console.log("Éditeur : coloration des mnémoniques, registres, nombres, labels et commentaires ; échappement HTML et synchronisation des repères validés.");
