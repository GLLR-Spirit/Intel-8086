const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const html=fs.readFileSync("index.html","utf8"),match=html.match(/<script>([\s\S]*?)<\/script>/);assert.ok(match);
const elements=new Map();function element(id){if(!elements.has(id))elements.set(id,{id,value:"",textContent:"",innerHTML:"",className:"",dataset:{},onclick:null,oninput:null,onchange:null});return elements.get(id);}
const context={document:{getElementById:element,querySelectorAll:()=>[]},localStorage:{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},console};vm.createContext(context);
const injection="\nglobalThis.segmentStringAudit={assemble:s=>assembleProgram(s),disassemble:b=>disassembleBytes(b),execute:s=>executeAll(s),binary:(b,c,i,st)=>executeBinary(b,c,i,st)};\n})();\n";
const instrumented=match[1].replace(/\n\}\)\(\);\s*$/,injection);assert.notEqual(instrumented,match[1]);vm.runInContext(instrumented,context,{timeout:30000});
const api=context.segmentStringAudit;assert.ok(api);
let passed=0,failed=0;
function test(name,fn){try{fn();passed++;console.log("PASS "+name);}catch(e){failed++;console.error("FAIL "+name+": "+e.message);}}
function physical(seg,off){return (((seg&65535)<<4)+(off&65535))&0xfffff;}
function byte(state,seg,off,value,label){assert.equal(state.mem[physical(seg,off)],value,label);}
function word(state,seg,off,value,label){byte(state,seg,off,value&255,label+" low");byte(state,seg,(off+1)&65535,(value>>8)&255,label+" high");}
function both(source){const a=api.assemble(source),bytes=Array.from(a.bytes),s=api.execute(source),b=api.binary(bytes,0,0,{});assert.ok(!s.error,"source: "+s.error);assert.ok(!b.error,"binary: "+b.error);assert.equal(s.execution.mode,"binary-offset");assert.equal(b.execution.mode,"dynamic-binary");return {s,b,bytes,a};}
const segments=["DS","ES","SS","CS"];
const sourceOps=[
 ["MOVSB","MOV BYTE PTR","5Ah",8],
 ["MOVSW","MOV WORD PTR","5A6Bh",16],
 ["LODSB","MOV BYTE PTR","5Ah",8],
 ["LODSW","MOV WORD PTR","5A6Bh",16],
 ["CMPSB","MOV BYTE PTR","5Ah",8],
 ["CMPSW","MOV WORD PTR","5A6Bh",16]
];
for(const seg of segments)for(const [mnemonic,move,value,bits] of sourceOps){
 test(seg+" override source for "+mnemonic+" (source + binary)",()=>{
  const src=[
   "MOV AX,1000h","MOV DS,AX",
   "MOV AX,2000h","MOV ES,AX",
   "MOV AX,3000h","MOV SS,AX",
   "MOV SI,0500h","MOV DI,0600h",
   move+" "+seg+":[0500h],"+value,
   move+" ES:[0600h],"+value,
   seg+": "+mnemonic,
   "HLT"
  ].join("\n");
  const {s,b,bytes,a}=both(src);
  const encoded=a.rows.find(row=>row.instruction.trim().toUpperCase()===(seg+": "+mnemonic).toUpperCase());
  assert.ok(encoded,"assembled row for "+seg+": "+mnemonic+" exists");
  assert.equal(encoded.bytes[0],({DS:0x3E,ES:0x26,SS:0x36,CS:0x2E})[seg],"segment override is the first byte of the targeted instruction");
  for(const st of [s,b]){
   if(mnemonic==="MOVSB")byte(st,0x2000,0x0600,0x5A,seg+" MOVSB destination");
   if(mnemonic==="MOVSW")word(st,0x2000,0x0600,0x5A6B,seg+" MOVSW destination");
   if(mnemonic==="LODSB")assert.equal(st.reg.AX&255,0x5A);
   if(mnemonic==="LODSW")assert.equal(st.reg.AX,0x5A6B);
   if(mnemonic==="CMPSB"||mnemonic==="CMPSW")assert.equal(st.flags.ZF,1,seg+" CMPS compares selected source against ES destination");
   assert.equal(st.reg.SI,0x0500+(bits/8),seg+" SI increment");
   if(["MOVSB","MOVSW","CMPSB","CMPSW"].includes(mnemonic))assert.equal(st.reg.DI,0x0600+(bits/8),seg+" DI increment");
   else assert.equal(st.reg.DI,0x0600,seg+" DI unchanged");
  }
 });
}
for(const seg of segments)for(const mnemonic of ["STOSB","STOSW","SCASB","SCASW"]){
 test(seg+" override does not redirect ES destination for "+mnemonic+" (source + binary)",()=>{
  const isWord=mnemonic.endsWith("W"),width=isWord?"WORD":"BYTE",value=isWord?"5A6Bh":"5Ah";
  const src=[
   "MOV AX,2000h","MOV ES,AX",
   "MOV AX,3000h","MOV SS,AX",
   "MOV DI,0600h",
   "MOV "+width+" PTR ES:[0600h],"+value,
   isWord?"MOV AX,5A6Bh":"MOV AL,5Ah",
   seg+": "+mnemonic,
   "HLT"
  ].join("\n");
  const {s,b,bytes,a}=both(src);
  const encoded=a.rows.find(row=>row.instruction.trim().toUpperCase()===(seg+": "+mnemonic).toUpperCase());
  assert.ok(encoded,"assembled row for "+seg+": "+mnemonic+" exists");
  assert.equal(encoded.bytes[0],({DS:0x3E,ES:0x26,SS:0x36,CS:0x2E})[seg],"segment override is the first byte of the targeted instruction");
  for(const st of [s,b]){
   if(mnemonic.startsWith("STOS")){
    if(isWord)word(st,0x2000,0x0600,0x5A6B,seg+" STOSW remains ES");
    else byte(st,0x2000,0x0600,0x5A,seg+" STOSB remains ES");
   } else assert.equal(st.flags.ZF,1,seg+" SCAS reads ES:DI");
   assert.equal(st.reg.DI,0x0600+(isWord?2:1));
  }
 });
}
console.log("8086 string segment override audit: "+passed+"/"+(passed+failed)+" scenarios passed.");
if(failed)process.exit(1);
