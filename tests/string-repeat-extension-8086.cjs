const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const html=fs.readFileSync("index.html","utf8"),match=html.match(/<script>([\s\S]*?)<\/script>/);assert.ok(match);
const elements=new Map();function element(id){if(!elements.has(id))elements.set(id,{id,value:"",textContent:"",innerHTML:"",className:"",dataset:{},onclick:null,oninput:null,onchange:null});return elements.get(id);}
const context={document:{getElementById:element,querySelectorAll:()=>[]},localStorage:{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},console};vm.createContext(context);
const injection="\nglobalThis.repeatStringAudit={assemble:s=>assembleProgram(s),execute:s=>executeAll(s),binary:(b,c,i,st)=>executeBinary(b,c,i,st)};\n})();\n";
const instrumented=match[1].replace(/\n\}\)\(\);\s*$/,injection);assert.notEqual(instrumented,match[1]);vm.runInContext(instrumented,context,{timeout:30000});
const api=context.repeatStringAudit;assert.ok(api);let passed=0,failed=0;
function test(name,fn){try{fn();passed++;console.log("PASS "+name);}catch(e){failed++;console.error("FAIL "+name+": "+e.message);}}
function phys(seg,off){return (((seg&65535)<<4)+(off&65535))&0xfffff;}
function byte(st,seg,off,v,label){assert.equal(st.mem[phys(seg,off)],v,label);}
function word(st,seg,off,v,label){byte(st,seg,off,v&255,label+" low");byte(st,seg,(off+1)&65535,(v>>8)&255,label+" high");}
function both(source){const a=api.assemble(source),bytes=Array.from(a.bytes),s=api.execute(source),b=api.binary(bytes,0,0,{});assert.ok(!s.error,"source "+s.error);assert.ok(!b.error,"binary "+b.error);return {s,b,bytes,a};}
const cases=[
 ["REP MOVSW transfers two words",[
 "MOV AX,1000h","MOV DS,AX","MOV AX,2000h","MOV ES,AX","MOV SI,0100h","MOV DI,0200h",
 "MOV WORD PTR [SI],1234h","MOV WORD PTR [SI+2],5678h","MOV CX,2","CLD","REP MOVSW","HLT"],(st)=>{
 word(st,0x2000,0x0200,0x1234,"MOVSW first");word(st,0x2000,0x0202,0x5678,"MOVSW second");assert.equal(st.reg.CX,0);assert.equal(st.reg.SI,0x0104);assert.equal(st.reg.DI,0x0204);}],
 ["REP LODSB loads final byte and exhausts CX",[
 "MOV AX,1000h","MOV DS,AX","MOV SI,0100h","MOV BYTE PTR [SI],11h","MOV BYTE PTR [SI+1],22h","MOV CX,2","CLD","REP LODSB","HLT"],(st)=>{
 assert.equal(st.reg.AX&255,0x22);assert.equal(st.reg.CX,0);assert.equal(st.reg.SI,0x0102);}],
 ["REP LODSW loads final word and exhausts CX",[
 "MOV AX,1000h","MOV DS,AX","MOV SI,0100h","MOV WORD PTR [SI],1234h","MOV WORD PTR [SI+2],5678h","MOV CX,2","CLD","REP LODSW","HLT"],(st)=>{
 assert.equal(st.reg.AX,0x5678);assert.equal(st.reg.CX,0);assert.equal(st.reg.SI,0x0104);}],
 ["REP STOSB writes two bytes to ES:DI",[
 "MOV AX,2000h","MOV ES,AX","MOV DI,0200h","MOV AL,6Ch","MOV CX,2","CLD","REP STOSB","HLT"],(st)=>{
 byte(st,0x2000,0x0200,0x6C,"STOSB first");byte(st,0x2000,0x0201,0x6C,"STOSB second");assert.equal(st.reg.CX,0);assert.equal(st.reg.DI,0x0202);}],
 ["REP STOSW writes two words to ES:DI",[
 "MOV AX,2000h","MOV ES,AX","MOV DI,0200h","MOV AX,0BEEFh","MOV CX,2","CLD","REP STOSW","HLT"],(st)=>{
 word(st,0x2000,0x0200,0xBEEF,"STOSW first");word(st,0x2000,0x0202,0xBEEF,"STOSW second");assert.equal(st.reg.CX,0);assert.equal(st.reg.DI,0x0204);}],
 ["REPE CMPSW stops at first unequal word",[
 "MOV AX,1000h","MOV DS,AX","MOV AX,2000h","MOV ES,AX","MOV SI,0100h","MOV DI,0200h",
 "MOV WORD PTR [SI],1111h","MOV WORD PTR [SI+2],2222h","MOV WORD PTR ES:[DI],1111h","MOV WORD PTR ES:[DI+2],3333h","MOV CX,3","CLD","REPE CMPSW","HLT"],(st)=>{
 assert.equal(st.reg.CX,1);assert.equal(st.reg.SI,0x0104);assert.equal(st.reg.DI,0x0204);assert.equal(st.flags.ZF,0);}],
 ["REPNE SCASW stops when AX equals ES:DI",[
 "MOV AX,2000h","MOV ES,AX","MOV DI,0200h","MOV WORD PTR ES:[DI],1111h","MOV WORD PTR ES:[DI+2],BEEFh","MOV WORD PTR ES:[DI+4],3333h","MOV AX,BEEFh","MOV CX,3","CLD","REPNE SCASW","HLT"],(st)=>{
 assert.equal(st.reg.CX,1);assert.equal(st.reg.DI,0x0204);assert.equal(st.flags.ZF,1);}]
];
for(const [name,lines,verify] of cases)test(name+" (source + binary)",()=>{
 const {s,b,bytes,a}=both(lines.join("\n"));
 const expectedPrefix=name.startsWith("REPNE")?0xF2:0xF3;
 const repeatLine=lines.find(line=>/^(?:REP|REPE|REPNE)\s+(?:MOVS|LODS|STOS|CMPS|SCAS)[BW]$/i.test(line));
 const encoded=a.rows.find(row=>row.instruction.trim().toUpperCase()===repeatLine.toUpperCase());
 assert.ok(encoded,"assembled repeated-string instruction row exists");
 assert.equal(encoded.bytes[0],expectedPrefix,expectedPrefix===0xF2?"REPNE prefix is attached to the targeted instruction":"REP/REPE prefix is attached to the targeted instruction");
 for(const st of [s,b])verify(st);
});
test("REP LODSB with CX=0 leaves AL, SI and CX unchanged",()=>{
 const {s,b}=both(["MOV AX,1000h","MOV DS,AX","MOV SI,0100h","MOV AL,5Ah","MOV CX,0","REP LODSB","HLT"].join("\n"));
 for(const st of [s,b]){assert.equal(st.reg.AX&255,0x5A);assert.equal(st.reg.SI,0x0100);assert.equal(st.reg.CX,0);}
});

const directionCases=[
 ["REP MOVSB with DF=1",[
  "MOV AX,1000h","MOV DS,AX","MOV AX,2000h","MOV ES,AX","MOV SI,0101h","MOV DI,0201h",
  "MOV BYTE PTR [0101h],11h","MOV BYTE PTR [0100h],22h","MOV CX,2","STD","REP MOVSB","HLT"
 ],st=>{byte(st,0x2000,0x0201,0x11,"MOVSB high");byte(st,0x2000,0x0200,0x22,"MOVSB low");assert.equal(st.reg.SI,0x00FF);assert.equal(st.reg.DI,0x01FF);assert.equal(st.reg.CX,0);}],
 ["REP MOVSW with DF=1",[
  "MOV AX,1000h","MOV DS,AX","MOV AX,2000h","MOV ES,AX","MOV SI,0102h","MOV DI,0202h",
  "MOV WORD PTR [0102h],1122h","MOV WORD PTR [0100h],3344h","MOV CX,2","STD","REP MOVSW","HLT"
 ],st=>{word(st,0x2000,0x0202,0x1122,"MOVSW high");word(st,0x2000,0x0200,0x3344,"MOVSW low");assert.equal(st.reg.SI,0x00FE);assert.equal(st.reg.DI,0x01FE);assert.equal(st.reg.CX,0);}],
 ["REP LODSB with DF=1",[
  "MOV AX,1000h","MOV DS,AX","MOV SI,0101h","MOV BYTE PTR [0101h],11h","MOV BYTE PTR [0100h],22h","MOV CX,2","STD","REP LODSB","HLT"
 ],st=>{assert.equal(st.reg.AX&255,0x22);assert.equal(st.reg.SI,0x00FF);assert.equal(st.reg.CX,0);}],
 ["REP LODSW with DF=1",[
  "MOV AX,1000h","MOV DS,AX","MOV SI,0102h","MOV WORD PTR [0102h],1122h","MOV WORD PTR [0100h],3344h","MOV CX,2","STD","REP LODSW","HLT"
 ],st=>{assert.equal(st.reg.AX,0x3344);assert.equal(st.reg.SI,0x00FE);assert.equal(st.reg.CX,0);}],
 ["REP STOSB with DF=1",[
  "MOV AX,2000h","MOV ES,AX","MOV DI,0201h","MOV AL,5Ah","MOV CX,2","STD","REP STOSB","HLT"
 ],st=>{byte(st,0x2000,0x0201,0x5A,"STOSB high");byte(st,0x2000,0x0200,0x5A,"STOSB low");assert.equal(st.reg.DI,0x01FF);assert.equal(st.reg.CX,0);}],
 ["REP STOSW with DF=1",[
  "MOV AX,2000h","MOV ES,AX","MOV DI,0202h","MOV AX,5A6Bh","MOV CX,2","STD","REP STOSW","HLT"
 ],st=>{word(st,0x2000,0x0202,0x5A6B,"STOSW high");word(st,0x2000,0x0200,0x5A6B,"STOSW low");assert.equal(st.reg.DI,0x01FE);assert.equal(st.reg.CX,0);}],
 ["REPE CMPSB with DF=1 stops at second byte",[
  "MOV AX,1000h","MOV DS,AX","MOV AX,2000h","MOV ES,AX","MOV SI,0101h","MOV DI,0201h",
  "MOV BYTE PTR [0101h],11h","MOV BYTE PTR [0100h],22h","MOV BYTE PTR ES:[0201h],11h","MOV BYTE PTR ES:[0200h],33h",
  "MOV CX,2","STD","REPE CMPSB","HLT"
 ],st=>{assert.equal(st.reg.CX,0);assert.equal(st.reg.SI,0x00FF);assert.equal(st.reg.DI,0x01FF);assert.equal(st.flags.ZF,0);}],
 ["REPE CMPSW with DF=1 stops at second word",[
  "MOV AX,1000h","MOV DS,AX","MOV AX,2000h","MOV ES,AX","MOV SI,0102h","MOV DI,0202h",
  "MOV WORD PTR [0102h],1111h","MOV WORD PTR [0100h],2222h","MOV WORD PTR ES:[0202h],1111h","MOV WORD PTR ES:[0200h],3333h",
  "MOV CX,2","STD","REPE CMPSW","HLT"
 ],st=>{assert.equal(st.reg.CX,0);assert.equal(st.reg.SI,0x00FE);assert.equal(st.reg.DI,0x01FE);assert.equal(st.flags.ZF,0);}],
 ["REPNE SCASB with DF=1 stops at lower byte match",[
  "MOV AX,2000h","MOV ES,AX","MOV DI,0201h","MOV BYTE PTR ES:[0201h],11h","MOV BYTE PTR ES:[0200h],5Ah",
  "MOV AL,5Ah","MOV CX,2","STD","REPNE SCASB","HLT"
 ],st=>{assert.equal(st.reg.CX,0);assert.equal(st.reg.DI,0x01FF);assert.equal(st.flags.ZF,1);}],
 ["REPNE SCASW with DF=1 stops at lower word match",[
  "MOV AX,2000h","MOV ES,AX","MOV DI,0202h","MOV WORD PTR ES:[0202h],1111h","MOV WORD PTR ES:[0200h],5A6Bh",
  "MOV AX,5A6Bh","MOV CX,2","STD","REPNE SCASW","HLT"
 ],st=>{assert.equal(st.reg.CX,0);assert.equal(st.reg.DI,0x01FE);assert.equal(st.flags.ZF,1);}]
];
for(const [name,lines,verify] of directionCases)test(name+" (source + binary)",()=>{
 const {s,b,bytes,a}=both(lines.join("\n"));
 const expectedPrefix=name.startsWith("REPNE")?0xF2:0xF3;
 const repeatLine=lines.find(line=>/^(?:REP|REPE|REPNE)\s+(?:MOVS|LODS|STOS|CMPS|SCAS)[BW]$/i.test(line));
 const encoded=a.rows.find(row=>row.instruction.trim().toUpperCase()===repeatLine.toUpperCase());
 assert.ok(encoded,"assembled repeated-string instruction row exists");
 assert.equal(encoded.bytes[0],expectedPrefix,expectedPrefix===0xF2?"REPNE prefix is attached to the targeted instruction":"REP/REPE prefix is attached to the targeted instruction");
 for(const st of [s,b]){verify(st);assert.equal(st.flags.DF,1,"DF remains set after string operation");}
});

console.log("8086 repeated string extension audit: "+passed+"/"+(passed+failed)+" tests passed.");
if(failed)process.exit(1);


const segmentRepeatCases=[
 ["SS override + REP MOVSB + DF=1",[
  "MOV AX,3000h","MOV SS,AX","MOV AX,2000h","MOV ES,AX","MOV SI,0101h","MOV DI,0201h",
  "MOV BYTE PTR SS:[0101h],11h","MOV BYTE PTR SS:[0100h],22h","MOV CX,2","STD","SS: REP MOVSB","HLT"
 ],st=>{byte(st,0x2000,0x0201,0x11,"SS REP MOVSB high");byte(st,0x2000,0x0200,0x22,"SS REP MOVSB low");assert.equal(st.reg.SI,0x00FF);assert.equal(st.reg.DI,0x01FF);assert.equal(st.reg.CX,0);}],
 ["SS override + REP LODSW + DF=1",[
  "MOV AX,3000h","MOV SS,AX","MOV SI,0102h","MOV WORD PTR SS:[0102h],1122h","MOV WORD PTR SS:[0100h],3344h",
  "MOV CX,2","STD","SS: REP LODSW","HLT"
 ],st=>{assert.equal(st.reg.AX,0x3344);assert.equal(st.reg.SI,0x00FE);assert.equal(st.reg.CX,0);}],
 ["SS override + REPE CMPSB + DF=1",[
  "MOV AX,3000h","MOV SS,AX","MOV AX,2000h","MOV ES,AX","MOV SI,0101h","MOV DI,0201h",
  "MOV BYTE PTR SS:[0101h],11h","MOV BYTE PTR SS:[0100h],22h",
  "MOV BYTE PTR ES:[0201h],11h","MOV BYTE PTR ES:[0200h],33h",
  "MOV CX,2","STD","SS: REPE CMPSB","HLT"
 ],st=>{assert.equal(st.reg.CX,0);assert.equal(st.reg.SI,0x00FF);assert.equal(st.reg.DI,0x01FF);assert.equal(st.flags.ZF,0);}]
];
for(const [name,lines,verify] of segmentRepeatCases)test(name+" (source + binary)",()=>{
 const {s,b,bytes,a}=both(lines.join("\n"));
 const repeatedLine=lines.find(line=>/^SS:\s+REP(?:E)?\s+/i.test(line));
 const encoded=a.rows.find(row=>row.instruction.trim().toUpperCase()===repeatedLine.toUpperCase());
 assert.ok(encoded,"assembled SS-prefixed repeated-string row exists");
 assert.deepEqual(Array.from(encoded.bytes.slice(0,2)),[0x36,0xF3],"SS and REP prefixes are attached to the targeted instruction in order");
 for(const st of [s,b]){verify(st);assert.equal(st.flags.DF,1,"DF remains set after combined prefixes");}
});
console.log("8086 repeated string segment-interaction audit: "+segmentRepeatCases.length+" scenarios.");
if(failed)process.exit(1);
