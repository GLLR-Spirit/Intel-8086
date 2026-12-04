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
  document: {getElementById:element,querySelectorAll:()=>[]},
  localStorage: {getItem:()=>null,setItem:()=>{},removeItem:()=>{}},
  console
};
const injection = [
  "globalThis.__exerciseCertification = { exercises, executeAll, executeBinary, assembleProgram, parseProgram, exerciseMethodSatisfied, exerciseAdditionalOracle };",
  "})();"
].join("\n");
const instrumented = match[1].replace(/\}\)\(\);\s*$/, injection);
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
    assert.ok(Array.isArray(metadata.requiredOperands)&&metadata.requiredOperands.length>0,
      id+" must have ordered, exact executed-operand requirements");
    const source=api.executeAll(guide.solution);
    assert.ok(!source.error,id+" source correction executes: "+String(source.error||""));
    assert.equal(exercise[3](source),true,id+" source correction satisfies functional validator");
    assert.equal(api.exerciseMethodSatisfied(index,source),true,id+" source correction demonstrates its required method");
    assert.equal(api.exerciseAdditionalOracle(index,source,guide.solution),true,id+" additional independent oracle");
    const stripped={...source,instructionTrace:[]};
    assert.equal(api.exerciseMethodSatisfied(index,stripped),false,id+" must reject a result-only trace bypass");
    // Every declared opcode requirement must be indispensable to the contract.
    for(const sequence of sequences){
      const removed=sequence[0];
      const mutated={...source,instructionTrace:(source.instructionTrace||[]).filter(step=>step.op!==removed)};
      assert.equal(api.exerciseMethodSatisfied(index,mutated),false,id+" must reject removal of required opcode "+removed);
    }
    // requiredOperands is an unordered set of exact operand tuples; ordering is enforced only by explicit sequences.
    const requiredOperands=metadata.requiredOperands||[];
    for(const requirement of metadata.requiredOperandCounts||[]){
      const matches=(source.instructionTrace||[]).filter(step=>step.op===requirement.op&&step.args.length===requirement.args.length&&step.args.every((arg,i)=>arg===requirement.args[i]));
      assert.equal(matches.length,requirement.count,id+" exact executed count for "+requirement.op+" "+requirement.args.join(","));
      const firstMatchIndex=(source.instructionTrace||[]).findIndex(step=>
        step.op===requirement.op&&step.args.length===requirement.args.length&&step.args.every((arg,i)=>arg===requirement.args[i]));
      assert.notEqual(firstMatchIndex,-1,id+" reference trace must contain counted instruction "+requirement.op);
      const removedOne={...source,instructionTrace:(source.instructionTrace||[]).filter((step,traceIndex)=>traceIndex!==firstMatchIndex)};
      assert.equal(api.exerciseMethodSatisfied(index,removedOne),false,id+" must reject a missing counted instruction "+requirement.op);
    }
    for(const sequence of metadata.requiredOperandSequences||[]){
      if(sequence.length<2)continue;
      const matched=[];
      let cursor=0;
      for(const step of source.instructionTrace||[]){
        const expected=sequence[cursor];
        if(expected&&step.op===expected.op&&step.args.length===expected.args.length&&step.args.every((arg,i)=>arg===expected.args[i])){
          matched.push(step);cursor++;
          if(cursor===sequence.length)break;
        }
      }
      assert.equal(cursor,sequence.length,id+" reference trace must contain its explicit ordered operand sequence");
      const reversed={...source,instructionTrace:matched.slice().reverse()};
      assert.equal(api.exerciseMethodSatisfied(index,reversed),false,id+" must reject reversal of its explicit operand sequence");
    }
    if(requiredOperands.length){
      const first=requiredOperands[0];
      const altered={...source,instructionTrace:(source.instructionTrace||[]).map(step=>step.op===first.op&&step.args.length===first.args.length&&step.args.every((arg,i)=>arg===first.args[i])?(first.args.length?{...step,args:step.args.map((arg,i)=>i===0?"__ALTERED_OPERAND__":arg)}:{...step,op:"__ALTERED_OPCODE__"}):step)};
      assert.equal(api.exerciseMethodSatisfied(index,altered),false,id+" must reject altered required operands");
    }
    const assembled=api.assembleProgram(guide.solution);
    const haltRows=(assembled.rows||[]).filter(row=>/^HLT$/i.test(row.instruction||""));
    assert.equal(haltRows.length,1,id+" correction must have exactly one explicit HLT termination");
    assert.equal(source.reg.IP,(haltRows[0].offset+haltRows[0].size)&65535,id+" source execution must stop immediately after HLT");
    const parsed=api.parseProgram(guide.solution);
    const vectorContracts={32:0x30,45:0x31,46:0x30,47:0x31};
    if(Object.prototype.hasOwnProperty.call(vectorContracts,index)){
      const vector=vectorContracts[index];
      assert.equal(parsed.vectors&&parsed.vectors[String(vector)],"HANDLER",id+" must declare its exact software interrupt vector and handler");
    }
    if(index===33)assert.equal(assembled.ports&&assembled.ports[0x20],0x55,"EX34 must declare port 20h with seed value 55h");
    const mem={};
    for(const [vectorText,label] of Object.entries(parsed.vectors||{})){
      const vector=Number(vectorText),offset=assembled.symbols[label],base=vector*4;
      assert.ok(Number.isInteger(offset),id+" VECTOR target resolves");
      mem[String(base)]=offset&255;mem[String(base+1)]=(offset>>>8)&255;mem[String(base+2)]=0;mem[String(base+3)]=0;
    }
    const binary=api.executeBinary(assembled.bytes,0,0,{mem,io:assembled.ports||{}});
    assert.ok(!binary.error,id+" binary correction executes: "+String(binary.error||""));
    assert.equal(exercise[3](binary),true,id+" binary correction satisfies functional validator");
    assert.equal(api.exerciseAdditionalOracle(index,binary,guide.solution),true,id+" binary additional oracle");
    summary.push({id,title:exercise[0],instructions:(source.instructionTrace||[]).length,contracts:sequences.length});
  }catch(error){failures.push(id+" ("+(exercise&&exercise[0]||"missing")+"): "+error.message);}
}
// The optimization exercise includes a conceptual answer rubric in addition to its executable SHL check.
const optimization=api.exercises[38]&&api.exercises[38][6];
assert.ok(optimization&&typeof optimization.prompt==="string"&&optimization.prompt.trim(),"EX39 must provide a written reasoning prompt.");
assert.ok(Array.isArray(optimization.criteria)&&optimization.criteria.length>=3&&optimization.criteria.every(item=>typeof item==="string"&&item.trim()),"EX39 must expose a concrete self-assessment rubric.");
assert.ok(typeof optimization.modelAnswer==="string"&&optimization.modelAnswer.trim(),"EX39 must provide a technically grounded model answer.");

// The integration exercises must prove preservation of a non-zero sentinel, not merely an unchanged zero.
for(const index of [46,47]){
  const exercise=api.exercises[index],state=api.executeAll(exercise[4].solution);
  assert.ok(!state.error,"EX"+(index+1)+" sentinel reference program executes");
  assert.equal(state.reg.BX,0xBEEF,"EX"+(index+1)+" must restore the non-zero BX sentinel");
  const corrupted={...state,reg:{...state.reg,BX:0}};
  assert.equal(exercise[3](corrupted),false,"EX"+(index+1)+" validator must reject loss of the BX sentinel");
  assert.equal(state.reg.SP,0xFFFE,"EX"+(index+1)+" must restore SP");
  assert.equal(state.stack.length,0,"EX"+(index+1)+" must leave the logical stack empty");
}
console.log("EX39 written-reasoning rubric and EX47–EX48 BX/SP preservation oracles PASS.");

const branchScenarios = [
  {index:3, replace:["MOV BX, 15","MOV BX, 14"], register:"CX", expected:0, label:"EX04 unequal comparison path"},
  {index:13, replace:["MOV AL, 0FCh","MOV AL, 4"], register:"CX", expected:0, label:"EX14 signed branch not-taken path"},
  {index:18, replace:["MOV AX, 8","MOV AX, 2"], register:"DX", expected:0, label:"EX19 less-or-equal path"},
  {index:19, replace:["MOV AL, 7Fh","MOV AL, 80h"], register:"DX", expected:0, label:"EX20 signed comparison false path"},
  {index:20, replace:["MOV AX, 17","MOV AX, 30"], register:"DX", expected:30, label:"EX21 maximum left operand path"}
];
for(const scenario of branchScenarios){
  const source=api.exercises[scenario.index][4].solution;
  assert.ok(source.includes(scenario.replace[0]),scenario.label+" fixture must match its reference source");
  const variant=source.replace(scenario.replace[0],scenario.replace[1]);
  const state=api.executeAll(variant);
  assert.ok(!state.error,scenario.label+" must execute: "+String(state.error||""));
  assert.equal(state.reg[scenario.register],scenario.expected,scenario.label+" expected "+scenario.register);
}
console.log("Branch-path certification: "+branchScenarios.length+"/"+branchScenarios.length+" alternate scenarios PASS.");

console.log("EXERCISE CERTIFICATION: "+summary.length+"/48 corrections passed source + binary + method + additional-oracle checks.");
if(failures.length)console.error("CERTIFICATION FINDINGS:\n"+failures.join("\n"));
assert.deepEqual(failures,[],"All 48 exercises must satisfy complete automated certification contracts.");
console.log("RESULT: 48/48 PASS — automated exercise certification gates satisfied.");
