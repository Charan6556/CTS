const {test}=require('node:test');
const assert=require('node:assert/strict');
const M=require('../match.js');
const base={name:'Test Candidate',degree:'master',years:0,auth:'needs',gradDate:'2026-12',clearance:false,strongSkills:'UVM\nPython\nVerilog\nSystemVerilog\nFPGA\nASIC\nTcl\nPerl',familiarSkills:'PCIe',mustNotClaim:'Formal verification',targetRoles:'Verification engineer',resumes:'Broad: UVM, Python, Rust\nNarrow: UVM'};
const run=(text,patch={})=>M.score({role:'Verification engineer',text},{...base,...patch});
const flags=(r,topic)=>r.flags.filter(f=>f.topic===topic);
test('retains inline requirements',()=>assert.deepEqual(run('Requirements: UVM').matches.map(x=>x.label),['UVM']));
test('case does not affect technical abbreviations',()=>assert.equal(run('Requirements\nUVM, FPGA, ASIC.').score,run('Requirements\nuvm, fpga, asic.').score));
test('custom alias extends dictionary',()=>assert.equal(run('Requirements: py3',{strongSkills:'Python = py3'}).matches[0].label,'Python'));
test('experience and degree apply independently in either order',()=>{for(const t of ['5 years of professional experience.\nMaster degree in EE.','Master degree in EE.\n5 years of professional experience.'])assert.equal(run('Requirements\n'+t).eligibility.status,'blocked')});
test('alternative degrees retain shared experience context',()=>{for(const t of ['BS + 3 years OR MS + 1 year experience.','BS + 3 years experience OR MS + 1 year experience.']){let r=run('Requirements\n'+t);assert(flags(r,'experience').some(f=>f.type==='risk'&&/1\+/.test(f.text)));assert(!flags(r,'experience').some(f=>f.type==='good'))}});
test('actual degree-only OR PhD remains an alternative',()=>assert(flags(run('Requirements\nBS + 3 years experience OR PhD.',{degree:'phd'}),'experience').some(f=>f.type==='good')));
test('all ANDed years in one clause are considered',()=>assert(flags(run('Requirements\n2 years of Python experience and 5 years of professional experience.'),'experience').some(f=>f.type==='block'&&/5 years/.test(f.text))));
test('clearance negation does not block',()=>assert(flags(run('Requirements\nNo security clearance is required.'),'clearance').every(f=>f.type==='good')));
test('active clearance requirement still blocks',()=>assert.equal(run('Requirements\nActive security clearance required.').eligibility.status,'blocked'));
test('preferred graduation is informational',()=>assert(flags(run('Preferred qualifications\nGraduation by May 2026.'),'graduation').every(f=>f.type==='info')));
test('required graduation window still applies',()=>assert.equal(run('Requirements\nMust graduate by May 2026.').eligibility.status,'blocked'));
test('simple OR is satisfied by one option',()=>assert.equal(run('Requirements\nPython or Rust experience.').requirements[0].groups[0].credit,1));
test('AND of OR slots does not collapse into one OR list',()=>{let r=run('Requirements\nUVM and (Python or Rust) experience.',{strongSkills:'UVM',familiarSkills:''});assert.deepEqual(r.requirements[0].groups.map(x=>x.options),[['UVM'],['Python','Rust']]);assert.equal(r.requirements[0].status,'partial')});
test('comma OR list stays a single alternative',()=>assert.deepEqual(run('Requirements\nPython, Perl, or Rust experience.').requirements[0].groups.map(x=>x.options),[['Python','Perl','Rust']]));
test('AND list requires all its options',()=>assert.equal(run('Requirements\nUVM and Python and Rust experience.').requirements[0].groups.length,3));
test('unsupported nested logic asks for review',()=>assert(run('Requirements\n(UVM and Python) or Rust experience.').confidence.unrecognized.some(x=>/UVM/.test(x))));
test('negated skill is excluded',()=>assert.equal(run('Requirements\nNo formal verification experience required.\nUVM experience.').dontClaim.length,0));
test('positive clause after negation remains',()=>assert.deepEqual(run('Requirements\nNo formal verification experience required, but Python expertise is essential.').matches.map(m=>m.label),['Python']));
test('single-line and multiline skills have equal scores and confidence',()=>{const a=run('Requirements\nUVM, Python, Verilog, SystemVerilog.'),b=run('Requirements\nUVM experience.\nPython experience.\nVerilog experience.\nSystemVerilog experience.');assert.equal(a.score,b.score);assert.equal(a.confidence.level,b.confidence.level)});
test('duplicating matching requirements does not increase score',()=>assert.equal(run('Requirements\nUVM experience.\nPython experience.\nRust experience.').score,run('Requirements\nUVM experience.\nPython experience.\nRust experience.\nUVM experience.\nUVM experience.').score));
test('missing mandatory skill prevents strong fit',()=>assert(run('Requirements\nUVM, Python, Verilog, SystemVerilog, FPGA, ASIC, Tcl, Perl.\nFormal verification expertise is mandatory.').score<80));
test('unfamiliar clause inside known requirement surfaces for review',()=>{let r=run('Requirements\nUVM, Python and expertise in photonic packaging.\nVerilog experience.\nSystemVerilog experience.');assert(r.confidence.unrecognized.some(x=>/photonic/.test(x)));assert(r.score<80);assert.equal(r.eligibility.status,'review')});
test('no recognized skills returns unknown rather than positive default',()=>assert.equal(run('Requirements\nProficiency in photonic packaging.').score,null));
test('broader resume coverage wins',()=>assert.equal(run('Requirements\nUVM and Python and Rust experience.').resume,'Broad'));
test('irrelevant resume keywords cannot lower coverage score',()=>assert.equal(run('Requirements\nUVM and Python and Rust experience.',{resumes:'Broad: UVM, Python, Rust, PCIe, DFT\nNarrow: UVM'}).resume,'Broad'));
test('identical resume coverage has no clear winner',()=>assert.equal(run('Requirements\nUVM experience.',{resumes:'A: UVM\nB: UVM, Python'}).resumePick.noClearWinner,true));
test('contradictory sponsorship becomes review rather than hard block',()=>{let r=run('Requirements\nWe cannot sponsor visas.\nWe sponsor visas.');assert(flags(r,'sponsorship').every(f=>f.type!=='block'));assert(flags(r,'sponsorship').some(f=>/Conflicting/.test(f.text)))});
test('no sponsorship still blocks candidate who needs it',()=>assert.equal(run('Requirements\nWe cannot sponsor visas.').eligibility.status,'blocked'));

test('slash alternative does not absorb an independent comma-separated skill',()=>assert.deepEqual(run('Requirements\nVerilog/SystemVerilog, Python experience.').requirements[0].groups.map(x=>x.options),[['Verilog','SystemVerilog'],['Python']]));
test('leading or on next line preserves a qualification alternative',()=>assert.notEqual(run('Requirements\nBS + 5 years of experience.\nor MS + 2 years of experience.',{years:2}).eligibility.status,'blocked'));
test('Vocabulary is shared but skill credit is individual for different occupations',()=>{
 assert.equal(Object.keys(M.fields).length,20);
 for(const pair of ['Budgeting, Bookkeeping','Patient care, Phlebotomy','Lesson planning, Classroom management','Welding, Carpentry','Decorative glazing, Clay forming','SQL, Tableau','Figma, Wireframing','UVM, SystemVerilog']){
 const input={role:'Specialist',text:'Minimum qualifications:\nExperience with '+pair.replace(', ',' and ')+'.'};
 assert.equal(M.score(input,{strongSkills:pair}).matches.length,2);
 assert.equal(M.score(input,{strongSkills:'Customer service'}).matches.length,0)
 }
});
