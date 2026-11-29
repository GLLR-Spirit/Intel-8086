const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");

const html = fs.readFileSync("index.html", "utf8");
const match = html.match(/<script>([\\s\\S]*?)<\\/script>/);
assert.ok(match, "Inline application script must exist");
const elements = new Map();
function element(id) {
  if (!elements.has(id)) elements.set(id, {id,value:"",textContent:"",innerHTML:"",className:"",dataset:{},onclick:null,oninput:null,onchange:null});
  return elements.get(id);
}
const context = {
  document: {getElementById:element,querySelectorAll:()=>[]},
  localStorage: {getItem:()=>null,setItem:()=>{},removeItem:()=>{}},
  console
};
const injection = [
  "globalThis.__exerciseCertification = { exercises, executeAll, executeBinary, assembleProgram, parseProgram, exerciseMethodSatisfied, exerciseAdditionalOracle };",
  "})();"
].join("\\n");
const instrumented = match[1].replace(/\\}\\)\\(\\);\\s*$/, injection);
assert.notEqual(instrumented,match[1],"Application closure injection point must exist");
vm.runInNewContext(instrumented,context,{timeout:30000});
const api=context.__exerciseCertification;
assert.ok(api,"Exercise certification API must be exposed");
assert.equal(api.exercises.length,48,"Exactly 48 exercises must be certified");

const failures=[];
const summary=[];
for(let index=0;index<48;index++){
  const exercise=api.exercises[index],guide=exercise&&exercise[4],id="EX"+String(index+1).padStart(2,"0");
  try{
    assert.ok(exercise&&typeof exercise[0]==="string"&&exercise[0].trim(),id+" title");
    assert.ok(typeof exercise[1]==="string"&&exercise[1].trim(),id+" statement");
    assert.ok(typeof exercise[2]==="string"&&exercise[2].trim(),id+" starter program");
    assert.ok(typeof exercise[3]==="function",id+" validator");
    assert.ok(guide&&typeof guide.solution==="string"&&guide.solution.trim(),id+" guided correction");
    const metadata=exercise[5]||{};
    const sequences=(metadata.requiredTrace?[metadata.requiredTrace]:[]).concat(metadata.requiredTraces||[]);
    assert.ok(sequences.length>0&&sequences.every(seq=>Array.isArray(seq)&&seq.length>0),
      id+" must have an explicit executed-method contract");
    const source=api.executeAll(guide.solution);
    assert.ok(!source.error,id+" source correction executes: "+String(source.error||""));
    assert.equal(exercise[3](source),true,id+" source correction satisfies functional validator");
    assert.equal(api.exerciseMethodSatisfied(index,source),true,id+" source correction demonstrates its required method");
    assert.equal(api.exerciseAdditionalOracle(index,source,guide.solution),true,id+" additional independent oracle");
    const trace=source.instructionTrace||[];
    const stripped={...source,instructionTrace:[]};
    assert.equal(api.exerciseMethodSatisfied(index,stripped),false,id+" must reject a result-only trace bypass");
    const assembled=api.assembleProgram(guide.solution);
    const parsed=api.parseProgram(guide.solution);
    const mem={};
    for(const [vectorText,label] of Object.entries(parsed.vectors||{})){
      const vector=Number(vectorText),offset=assembled.symbols[label],base=vector*4;
      assert.ok(Number.isInteger(offset),id+" VECTOR target resolves");
      mem[String(base)]=offset&255;mem[String(base+1)]=(offset>>>8)&255;mem[String(base+2)]=0;mem[String(base+3)]=0;
    }
    const binary=api.executeBinary(assembled.bytes,0,0,{mem,io:assembled.ports||{}});
    assert.ok(!binary.error,id+" binary correction executes: "+String(binary.error||""));
    assert.equal(exercise[3](binary),true,id+" binary correction satisfies functional validator");
    assert.equal(api.exerciseMethodSatisfied(index,binary),true,id+" binary correction demonstrates required method");
    assert.equal(api.exerciseAdditionalOracle(index,binary,guide.solution),true,id+" binary additional oracle");
    summary.push({id,title:exercise[0],instructions:trace.length,contracts:sequences.length});
  }catch(error){failures.push(id+" ("+(exercise&&exercise[0]||"missing") + "): "+error.message);}
}
console.log("EXERCISE CERTIFICATION: "+summary.length+"/48 corrections passed source + binary + method + additional-oracle checks.");
if(failures.length)console.error("CERTIFICATION FINDINGS:\\n"+failures.join("\\n"));
assert.deepEqual(failures,[],"All 48 exercises must satisfy complete automated certification contracts.");
console.log("RESULT: 48/48 PASS — automated exercise certification gates satisfied.");
