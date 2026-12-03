const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");

const html = fs.readFileSync("index.html", "utf8");
const start = html.indexOf("var BACKUP_VERSION=1");
const end = html.indexOf('$("exportBackup").onclick=', start);
assert.ok(start >= 0 && end > start, "Backup core must be present");
const source = html.slice(start, end);

function makeStore(seed = {}, failKey = null) {
  const data = new Map(Object.entries(seed));
  return {
    data,
    getItem(key) { return data.has(key) ? data.get(key) : null; },
    setItem(key, value) {
      if (key === failKey) throw new Error("simulated quota failure");
      data.set(key, String(value));
    },
    removeItem(key) { data.delete(key); }
  };
}
function makeData() {
  return {
    "i86-lessons-v2": ["lesson-1", "lesson-2"],
    "i86-exercises": ["exercise-1"],
    "i86-chapter-scores-v2": { "0": 8, "16": 10 },
    "i86-lesson-scores-v2": { "0-0": 3, "16-2": 2 },
    "i86-title": "Projet test",
    "i86-idea": "Description test",
    "i86-code": "MOV AX, 1\nHLT"
  };
}
function sandboxFor(store) {
  const noop = () => {};
  const elements = new Map();
  const $ = id => elements.get(id) || (elements.set(id, { value: "", textContent: "" }), elements.get(id));
  return {
    window: { localStorage: store },
    completed: new Set(), passed: new Set(), chapterScores: {}, lessonScores: {},
    $,
    renderLessons: noop, renderExercises: noop, stats: noop,
    document: { },
    Date, Array, Number, String, Math, RegExp, Error
  };
}
function load(store) {
  const sandbox = sandboxFor(store);
  vm.runInNewContext(source, sandbox, { timeout: 1000 });
  return sandbox;
}
function inRealm(sandbox, value) {
  return vm.runInNewContext("JSON.parse(" + JSON.stringify(JSON.stringify(value)) + ")", sandbox, { timeout: 1000 });
}
const valid = makeData();
{
  const sandbox = load(makeStore());
  assert.equal(sandbox.BACKUP_MAX_BYTES, 10 * 1024 * 1024);
  const realmValid = inRealm(sandbox, valid);
  assert.equal(sandbox.validateBackupData(realmValid), null);
  assert.equal(sandbox.validateBackupData(inRealm(sandbox, { ...valid, "i86-code": 42 })) !== null, true);
  const missing = { ...valid }; delete missing["i86-idea"];
  assert.match(sandbox.validateBackupData(inRealm(sandbox, missing)), /sept catégories/);
  assert.match(sandbox.validateBackupData(inRealm(sandbox, { ...valid, "i86-chapter-scores-v2": { "0": 11 } })), /scores des chapitres/);
  assert.match(sandbox.validateBackupData(inRealm(sandbox, { ...valid, "i86-lesson-scores-v2": { "0-0": 4 } })), /scores des leçons/);
  assert.match(sandbox.validateBackupData(inRealm(sandbox, { ...valid, "i86-lessons-v2": [""] })), /leçons terminées/);
}
{
  const sandbox = load(makeStore());
  const doc = { application: "Intel 8086 Lab", backupVersion: 1, createdAt: new Date().toISOString(), data: valid };
  assert.equal(sandbox.validateBackupDocument(inRealm(sandbox, doc)), null);
  assert.match(sandbox.validateBackupDocument(inRealm(sandbox, { ...doc, backupVersion: 99 })), /non prise en charge/);
  assert.match(sandbox.validateBackupDocument(inRealm(sandbox, { ...doc, application: "autre" })), /n'est pas une sauvegarde/);
  assert.match(sandbox.validateBackupDocument(inRealm(sandbox, { ...doc, createdAt: "date" })), /date de création/);
}
{
  const seed = {};
  Object.entries(valid).forEach(([key, value]) => {
    seed[key] = ["i86-title", "i86-idea", "i86-code"].includes(key) ? value : JSON.stringify(value);
  });
  const sandbox = load(makeStore(seed));
  assert.deepEqual(JSON.parse(JSON.stringify(sandbox.readCurrentBackupData())), { ...valid, "i86-projects-v1": [] });
}
{
  const old = makeData(), next = makeData();
  next["i86-title"] = "Sauvegarde restaurée";
  next["i86-code"] = "MOV BX, 2\nHLT";
  const seed = {};
  Object.entries(old).forEach(([key, value]) => {
    seed[key] = ["i86-title", "i86-idea", "i86-code"].includes(key) ? value : JSON.stringify(value);
  });
  const store = makeStore(seed), sandbox = load(store);
  const doc = { application: "Intel 8086 Lab", backupVersion: 1, createdAt: new Date().toISOString(), data: next };
  sandbox.restoreBackupDocument(inRealm(sandbox, doc));
  assert.equal(store.getItem("i86-title"), next["i86-title"]);
  assert.equal(store.getItem("i86-code"), next["i86-code"]);
  assert.deepEqual(JSON.parse(store.getItem("i86-lessons-v2")), next["i86-lessons-v2"]);
}
{
  const old = makeData(), next = makeData();
  const seed = {};
  Object.entries(old).forEach(([key, value]) => {
    seed[key] = ["i86-title", "i86-idea", "i86-code"].includes(key) ? value : JSON.stringify(value);
  });
  const store = makeStore(seed, "i86-idea"), sandbox = load(store);
  const before = Object.fromEntries(store.data);
  const doc = { application: "Intel 8086 Lab", backupVersion: 1, createdAt: new Date().toISOString(), data: next };
  assert.throws(() => sandbox.restoreBackupDocument(inRealm(sandbox, doc)), /données précédentes ont été rétablies/);
  assert.deepEqual(Object.fromEntries(store.data), before);
}
{
  const store = makeStore({ "i86-lessons-v2": "{" });
  const sandbox = load(store);
  assert.throws(() => sandbox.readCurrentBackupData(), /stockage local est inaccessible/);
}
{
  const brokenStore = {
    getItem() { throw new Error("SecurityError"); },
    setItem() { throw new Error("SecurityError"); },
    removeItem() {}
  };
  const sandbox = load(brokenStore);
  assert.throws(() => sandbox.readCurrentBackupData(), /stockage local est inaccessible/);
}
{
  const data = makeData(), seed = {};
  Object.entries(data).forEach(([key, value]) => {
    seed[key] = ["i86-title", "i86-idea", "i86-code"].includes(key) ? value : JSON.stringify(value);
  });
  const store = makeStore(seed), sandbox = load(store), before = Object.fromEntries(store.data);
  const invalid = { application: "Intel 8086 Lab", backupVersion: 2, createdAt: new Date().toISOString(), data };
  assert.throws(() => sandbox.restoreBackupDocument(inRealm(sandbox, invalid)), /non prise en charge/);
  assert.deepEqual(Object.fromEntries(store.data), before);
}
{
  const sandbox = load(makeStore());
  const invalid = inRealm(sandbox, { ...makeData(), extra: "unexpected" });
  assert.match(sandbox.validateBackupData(invalid), /sept catégories/);
}
{
  const store = makeStore({}, "i86-lessons-v2"), sandbox = load(store);
  const before = Object.fromEntries(store.data);
  const doc = { application: "Intel 8086 Lab", backupVersion: 1, createdAt: new Date().toISOString(), data: valid };
  assert.throws(() => sandbox.restoreBackupDocument(inRealm(sandbox, doc)), /Écriture impossible/);
  assert.deepEqual(Object.fromEntries(store.data), before);
}
{
  const brokenStore = {
    getItem() { throw new Error("SecurityError"); },
    setItem() { throw new Error("SecurityError"); },
    removeItem() {}
  };
  const sandbox = load(brokenStore);
  const doc = { application: "Intel 8086 Lab", backupVersion: 1, createdAt: new Date().toISOString(), data: valid };
  assert.throws(() => sandbox.restoreBackupDocument(inRealm(sandbox, doc)), /Impossible de lire les données actuelles/);
}
{
  const sandbox=load(makeStore());
  const project={id:"p-1",title:"Projet test",description:"Description",code:"MOV AX, 1\\nHLT",createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
  const current={...makeData(),"i86-projects-v1":[{...project,design:{type:"Invention / innovation",stage:"Prototypage",status:"En cours",problem:"Besoin à résoudre",audience:"Utilisateurs",solution:"Prototype",value:"Différenciation",requirements:"Fonctions clés",resources:"Compétences et matériel",milestones:"Étude\\nPrototype\\nTest",risks:"Coûts et délais",validation:"Tests utilisateurs",notes:"Décisions"}}]};
  assert.equal(sandbox.validateBackupData(inRealm(sandbox,current)),null,"Current eight-category backups with structured design briefs must validate.");
  assert.match(sandbox.validateBackupData(inRealm(sandbox,{...current,"i86-projects-v1":[{...project,title:""}]})),/liste des projets/,"Invalid project records must be rejected.");
  assert.match(sandbox.validateBackupData(inRealm(sandbox,{...current,"i86-projects-v1":[{...current["i86-projects-v1"][0],design:{...current["i86-projects-v1"][0].design,problem:42}}]})),/liste des projets/,"Invalid design field types must be rejected.");
  assert.match(sandbox.validateBackupData(inRealm(sandbox,{...current,"i86-projects-v1":[{...current["i86-projects-v1"][0],design:{...current["i86-projects-v1"][0].design,type:"Catégorie inconnue"}}]})),/liste des projets/,"Unknown project types must be rejected.");
  assert.match(sandbox.validateBackupData(inRealm(sandbox,{...current,"i86-projects-v1":[{...current["i86-projects-v1"][0],design:{...current["i86-projects-v1"][0].design,stage:"Étape inconnue"}}]})),/liste des projets/,"Unknown project stages must be rejected.");
  assert.match(sandbox.validateBackupData(inRealm(sandbox,{...current,"i86-projects-v1":[{...current["i86-projects-v1"][0],design:{...current["i86-projects-v1"][0].design,status:"État inconnu"}}]})),/liste des projets/,"Unknown project statuses must be rejected.");
  assert.match(sandbox.validateBackupData(inRealm(sandbox,{...current,"i86-projects-v1":[project,{...project}]})),/liste des projets/,"Duplicate project IDs must be rejected.");
  assert.deepEqual(JSON.parse(JSON.stringify(sandbox.validateBackupProjectCollection([]))),true);
}
{
  const store=makeStore(),sandbox=load(store);
  const data=sandbox.readCurrentBackupData();
  assert.deepEqual(JSON.parse(JSON.stringify(data["i86-projects-v1"])),[],"Legacy local profiles must default to an empty project collection.");
  const legacy={application:"Intel 8086 Lab",backupVersion:1,createdAt:new Date().toISOString(),data:makeData()};
  sandbox.restoreBackupDocument(inRealm(sandbox,legacy));
  assert.equal(store.getItem("i86-projects-v1"),"[]","Restoring a legacy seven-category backup must initialize projects without failure.");
}
console.log("14 groupes de tests sauvegarde/restauration exécutés avec succès.");
