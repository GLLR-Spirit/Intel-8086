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
const context = {document:{getElementById:element,querySelectorAll:()=>[]},localStorage:{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},console};
vm.createContext(context);
const injection = "\nglobalThis.__8086WordAluApi = {" +
  "\n execute: source => executeAll(source)," +
  "\n assemble: source => assembleProgram(source)," +
  "\n executeBinary: (bytes,cs,ip,state) => executeBinary(bytes,cs,ip,state)," +
  "\n arithmeticProbe: (a,b,kind,bits,carry) => { const old=cpu,state=fresh(); cpu=state; try { state.flags.CF=carry; const result=arithmetic(a,b,kind,bits); return {result,flags:Object.assign({},state.flags)}; } finally { cpu=old; } }" +
  "\n};\n})();\n";
const instrumented = match[1].replace(/\n\}\)\(\);\s*$/,injection);
assert.notEqual(instrumented,match[1],"Test API injection point must exist");
vm.runInContext(instrumented,context,{timeout:30000});
const api=context.__8086WordAluApi;
assert.ok(api,"16-bit ALU test API must be exposed");
function parity8(value){let n=0;for(let bit=0;bit<8;bit++)n+=(value>>bit)&1;return n%2===0?1:0;}
function independent(a,b,op,carryIn){
  const mask=0xFFFF,sign=0x8000,add=op==="ADD"||op==="ADC";
  const cin=op==="ADC"||op==="SBB"?carryIn:0;
  const result=(add?a+b+cin:a-b-cin)&mask;
  const of=add?((~(a^b)&(a^result)&sign)!==0):(((a^b)&(a^result)&sign)!==0);
  return {result,CF:add?(a+b+cin>mask?1:0):(a<b+cin?1:0),PF:parity8(result&255),
    AF:add?(((a&15)+(b&15)+cin)>15?1:0):((a&15)<((b&15)+cin)?1:0),
    ZF:result===0?1:0,SF:(result&sign)?1:0,OF:of?1:0};
}
const operations=[{op:"ADD",carry:0},{op:"ADC",carry:0},{op:"ADC",carry:1},
  {op:"SUB",carry:0},{op:"SBB",carry:0},{op:"SBB",carry:1},{op:"CMP",carry:0}];
// Four byte-pairings cover all 65,536 values in each operand lane per pattern.
// This is a broad operand-domain matrix, not all 2^32 possible pairs.
const permutations=[
  (i,j)=>[(i<<8)|j,(j<<8)|i],
  (i,j)=>[(i<<8)|j,((255-j)<<8)|((j+i)&255)],
  (i,j)=>[((i^j)<<8)|j,(j<<8)|((i*73+j)&255)],
  (i,j)=>[(i<<8)|((j*197+13)&255),((j^i)<<8)|i]
];
let oraclePairs=0,oracleAssertions=0;
for(let pattern=0;pattern<permutations.length;pattern++)
 for(let i=0;i<256;i++) for(let j=0;j<256;j++){
  const [a,b]=permutations[pattern](i,j);
  for(const {op,carry} of operations){
   const actual=api.arithmeticProbe(a,b,op,16,carry),expected=independent(a,b,op,carry);
   assert.equal(actual.result,expected.result,pattern+" "+op+" result "+a+"/"+b);
   for(const flag of ["CF","PF","AF","ZF","SF","OF"]){
    assert.equal(actual.flags[flag],expected[flag],pattern+" "+op+" "+flag+" "+a+"/"+b+" CF="+carry);
    oracleAssertions++;
   }
   oracleAssertions++;
  }
  oraclePairs++;
 }
function hex16(value){return "0"+value.toString(16).toUpperCase().padStart(4,"0")+"h";}
function runAndCheck(a,b,op,carry){
 const expected=independent(a,b,op,carry);
 const source=["MOV AX, "+hex16(a),"MOV BX, "+hex16(b),carry?"STC":"CLC",op+" AX, BX","HLT"].join("\n");
 const sourceState=api.execute(source);
 assert.ok(!sourceState.error,"source "+op+": "+sourceState.error);
 const bytes=Array.from(api.assemble(source).bytes),binaryState=api.executeBinary(bytes,0,0,{});
 assert.ok(!binaryState.error,"binary "+op+": "+binaryState.error);
 for(const [mode,state] of [["source",sourceState],["binary",binaryState]]){
  if(op==="CMP")assert.equal(state.reg.AX,a,mode+" CMP preserves AX");
  else assert.equal(state.reg.AX,expected.result,mode+" "+op+" result");
  assert.equal(state.reg.BX,b,mode+" preserves BX");
  for(const flag of ["CF","PF","AF","ZF","SF","OF"])assert.equal(state.flags[flag],expected[flag],mode+" "+op+" "+flag);
 }
}
const executionPairs=[
[0,0],[0,1],[1,0],[1,1],[15,1],[16,15],[255,1],[256,255],
[0x7FFF,1],[0x8000,0x8000],[0x8000,1],[0xFFFF,1],[0xFFFF,0xFFFF],[0xFFFE,0xFFFF],
[0x5555,0xAAAA],[0xAAAA,0x5555],[0x7FFF,0x8000],[0x8000,0x7FFF],[0xF0F0,0x0F0F],[0x0F0F,0xF0F0],
[0x1234,0x4321],[0xC739,0x39C7],[0xFE01,0x01FE],[0x81FF,0x7F01],[0xE020,0x20E0],[0xA55A,0x5AA5],
[0xDEAD,0xBEEF],[0x1357,0x2468],[0x0101,0xFEFF],[0xFF00,0x00FF],[0x8001,0x7FFF],[0x7F01,0x80FF]
];
let executionCases=0;
for(const [a,b] of executionPairs)for(const {op,carry} of operations){runAndCheck(a,b,op,carry);executionCases++;}
console.log("16-bit ALU operand matrix: "+oraclePairs+" operand pairs across four byte permutations.");
console.log("Independent oracle checks: "+oracleAssertions+" result/FLAGS comparisons (ADD/ADC/SUB/SBB/CMP).");
console.log("Instruction-level source/binary differential: "+executionCases+" programs; six defined arithmetic FLAGS checked.");
console.log("Scope: broad 16-bit operand-domain coverage, not exhaustive 2^32 operand pairs.");
