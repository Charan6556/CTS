// DOM simulation: tests local rendering and handlers, not browser layout or Chrome permissions.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
class Element {
  constructor(tag,doc){this.tagName=tag.toUpperCase();this.ownerDocument=doc;this.children=[];this.attributes={};this.dataset={};this.style={setProperty(k,v){this[k]=v}};this.listeners={};this._text='';this.hidden=false;this.open=false;this.value='';this.checked=false;
  this.classList={contains:c=>this.className.split(/\s+/).includes(c),add:(...cs)=>this.className=[...new Set([...this.className.split(/\s+/).filter(Boolean),...cs])].join(' '),remove:(...cs)=>this.className=this.className.split(/\s+/).filter(c=>!cs.includes(c)).join(' '),toggle:(c,force)=>{const on=force??!this.classList.contains(c);this.classList[on?'add':'remove'](c);return on}};}
  get className(){return this.attributes.class||''}set className(v){this.attributes.class=v}
  setAttribute(k,v){v=String(v);this.attributes[k]=v;if(k.startsWith('data-'))this.dataset[k.slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=v;if(k==='value')this.value=v;if(k==='checked')this.checked=true;if(k==='id')this.id=v;}
  getAttribute(k){return this.attributes[k]??null}
  get textContent(){return this._text+this.children.map(c=>c.textContent).join('')}
  set textContent(v){this._text=String(v);this.children=[]}
  appendChild(c){this.children.push(c);c.parentElement=this;return c}
  append(...cs){cs.flat().forEach(c=>this.appendChild(typeof c==='string'?this.ownerDocument.createTextNode(c):c))}
  addEventListener(t,fn){(this.listeners[t]??=[]).push(fn)}
  async fire(t,extra={}){const e={target:this,key:'',stopPropagation(){},preventDefault(){},...extra};for(const fn of this.listeners[t]||[])await fn(e)}
  focus(){this.ownerDocument.activeElement=this}
  querySelectorAll(selector){const all=[];const visit=e=>{for(const c of e.children){all.push(c);visit(c)}};visit(this);return all.filter(e=>selector.split(',').some(s=>match(e,s.trim())))}
  querySelector(s){return this.querySelectorAll(s)[0]||null}
  remove(){if(this.parentElement)this.parentElement.children=this.parentElement.children.filter(c=>c!==this)}
}
function match(e,s){const ps=s.split(/\s+(?![^[]*\])/);if(ps.length>1){if(!match(e,ps.pop()))return false;let p=e.parentElement;while(p){if(match(p,ps.join(' ')))return true;p=p.parentElement}return false}const tag=s.match(/^[\w-]+/);if(tag&&e.tagName!==tag[0].toUpperCase())return false;for(const c of s.matchAll(/\.([\w-]+)/g))if(!e.classList.contains(c[1]))return false;const id=s.match(/#([\w-]+)/);if(id&&e.id!==id[1])return false;for(const a of s.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g))if(e.getAttribute(a[1])==null||(a[2]!=null&&e.getAttribute(a[1])!==a[2]))return false;return true}
Object.defineProperty(Element.prototype,'firstChild',{get(){return this.children[0]||{textContent:this.dataset.tab}}});
Element.prototype.prepend=function(c){this.children.unshift(c);c.parentElement=this};
Element.prototype.after=function(c){const p=this.parentElement;p.children.splice(p.children.indexOf(this)+1,0,c);c.parentElement=p};
Element.prototype.before=function(c){const p=this.parentElement;p.children.splice(p.children.indexOf(this),0,c);c.parentElement=p};
Element.prototype.replaceChildren=function(...c){this.children=[];this.append(...c)};
function setup(studio=false){
const doc=new Element('document',null);doc.ownerDocument=doc;doc.createElement=t=>new Element(t,doc);doc.createElementNS=(_,t)=>doc.createElement(t);doc.createTextNode=t=>{const e=doc.createElement('#text');e.textContent=t;return e};doc.getElementById=id=>doc.querySelector('#'+id);
const html=fs.readFileSync(path.join(__dirname,'../dashboard.html'),'utf8').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/g,'');let stack=[doc];for(const t of html.matchAll(/<\/?[a-zA-Z][^>]*>/g)){const str=t[0],closing=str.startsWith('</'),name=str.match(/^<\/?([\w-]+)/)[1];if(closing){if(stack.length>1)stack.pop();continue}const el=doc.createElement(name);for(const a of str.matchAll(/([\w-]+)(?:="([^"]*)")?/g)){if(a.index<name.length+1)continue;el.setAttribute(a[1],a[2]||'')}stack.at(-1).appendChild(el);if(!/^(meta|link|input|img|br|hr|path|circle)$/.test(name)&&!str.endsWith('/>'))stack.push(el)}
doc.documentElement=doc.querySelector('html');doc.head=doc.querySelector('head');doc.body=doc.querySelector('body');doc.activeElement=doc.body;
const store={profile:{name:'Test',strongSkills:'UVM\nPython\nSystemVerilog',familiarSkills:'',degree:'master',years:0,auth:'needs',theme:'tapeout',themeMode:'light',motion:'off'},contacts:[],portals:{},jobs:[{key:'a',company:'Alpha',role:'Verification engineer',status:'Applied',followUp:'2020-01-01',jd:'Requirements\nUVM experience.\nPython experience.\nSystemVerilog proficiency.',created:'2026-01-01'},{key:'b',company:'Beta',role:'RTL engineer',status:'Planned',jd:'Requirements\nUVM experience.\nPython experience.\nFormal verification mandatory.',created:'2026-01-01'}]};
const ctx={document:doc,console,Intl,Date,Map,Set,WeakMap,performance,matchMedia:q=>({matches:q.includes('reduced-motion')}),setTimeout:fn=>{return 1},clearTimeout(){},requestAnimationFrame:fn=>fn(performance.now()),addEventListener(){},location:{hash:'',href:'http://preview.test/'},localStorage:{getItem(){return null},setItem(){}},chrome:{storage:{local:{get:async()=>store,set:async p=>Object.assign(store,p)},onChanged:{addListener(){}}},runtime:{openOptionsPage(){},getURL:p=>p},tabs:{create(){}}}};ctx.self=ctx;vm.createContext(ctx);
if(studio){
 const bucket=new Map();Object.assign(ctx,{URLSearchParams,URL,location:{protocol:'file:',search:studio==='empty'?'':'?demo',hash:''},localStorage:{getItem:k=>bucket.get(k),setItem:(k,v)=>bucket.set(k,v)}});
 for(const t of doc.querySelectorAll('.tab'))t.append(t.dataset.tab);
}
for(const f of [...(studio?['web.js']:[]),'themes.js',...(studio?['roles.js']:[]),'store.js','profile.js','match.js','fitview.js','dashboard.js','interactive.js',...(studio?['extract.js','applist.js','dash-extra.js','ocrparse.js','dash-capture.js','experience.js','studio.js']:[])])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',f),'utf8'),ctx,{filename:f});return {ctx,doc,store};}
const tick=()=>new Promise(r=>setImmediate(r));
test('dashboard filters, comparison selection, density and requirement explorer work in simulated DOM',async()=>{
const {ctx,doc}=setup();await tick();const C=ctx.CTS;assert(C.profile);assert.equal(doc.querySelectorAll('.focus-action').length,3);assert.equal(doc.querySelectorAll('.row').length,2);
await doc.querySelectorAll('.focus-action')[1].fire('click');assert.equal(doc.querySelectorAll('.row').length,1);
C.focusPipeline('all');assert.equal(doc.querySelectorAll('.row').length,2);
await doc.querySelector('.density').fire('click');assert(doc.querySelector('.list').classList.contains('compact'));
await doc.querySelector('.compare-check input').fire('change');assert.equal(C.compareKeys.length,1);assert.equal(doc.getElementById('compareDock').hidden,false);
C.toggleCompare('b');C.setTab('compare');assert.equal(doc.querySelectorAll('.compare-table thead th').length,3);assert(doc.querySelector('.compare-table').textContent.includes('Must-have gaps'));
C.toggleCompare('a');assert.equal(doc.querySelectorAll('.compare-table thead th').length,2);C.clearCompare();assert(doc.querySelector('.compare-empty'));
const box=doc.createElement('div');const r=ctx.JobMatch.score({text:'Requirements\nUVM and Python and Rust experience.',role:'Engineer'},C.profile);ctx.JobSaverFitView.render(box,r,{});
const gap=box.querySelectorAll('button').find(b=>b.textContent==='Gaps & basics');await gap.fire('click');assert.equal(box.querySelectorAll('.rq').filter(e=>!e.hidden).length,1);
const met=box.querySelectorAll('button').find(b=>b.textContent==='Met');await met.fire('click');assert.equal(box.querySelectorAll('.rq').filter(e=>!e.hidden).length,0);
const all=box.querySelectorAll('button').find(b=>b.textContent==='All');await all.fire('click');assert.equal(box.querySelectorAll('.rq').filter(e=>!e.hidden).length,1);
const expand=box.querySelectorAll('button').find(b=>b.textContent==='Expand all');await expand.fire('click');assert.equal(expand.getAttribute('aria-expanded'),'true');
});
test('comparison limit is three and removing a choice works',async()=>{const {ctx}=setup();await tick();ctx.CTS.jobs.push({key:'c',company:'C',role:'Test',status:'Planned'},{key:'d',company:'D',role:'Test',status:'Planned'});for(const k of ['a','b','c','d'])ctx.CTS.toggleCompare(k);assert.equal(ctx.CTS.compareKeys.length,3);ctx.CTS.toggleCompare('b');ctx.CTS.toggleCompare('d');assert.equal(ctx.CTS.compareKeys.join(','),'a,c,d')});

test('Demo loads all views and drills into application activity',async()=>{
 const {ctx,doc}=setup(true);await tick();const C=ctx.CTS;
 assert.equal(C.jobs.length,34);assert.equal(doc.querySelectorAll('.metric').length,4);
 await doc.querySelector('.barDay').fire('click');assert.match(doc.querySelector('.dayDetail').textContent,/applications/);
 await doc.querySelectorAll('.metric')[2].fire('click');assert.equal(C.tab,'pipeline');
 for(const page of ['calendar','companies','offers','insights','board','people','interviews','statuses','compare','lab','home']){
 C.setTab(page);assert.ok(doc.querySelector('#view').textContent.length,page)}
});
test('Status history persists in sample storage and canceled drafts leave no records',async()=>{
 const {ctx,doc}=setup(true);await tick();const C=ctx.CTS;
 await doc.getElementById('addBtn').fire('click');C.closeDrawer();assert.equal(C.jobs.length,34);
 C.updateJob(C.jobs[0].key,{status:'Offer'});await tick();
 assert.equal(JSON.parse(ctx.localStorage.getItem('cts62.sample')).jobs[0].history[0].to,'Offer');
 assert.equal(ctx.localStorage.getItem('cts6.personal'),undefined);
});
test('All role illustrations are distinct and support light and dark mode',async()=>{
 const {ctx,doc}=setup(true);await tick();
 const {roles,art,match}=ctx.RoleArt,keys=Object.keys(roles);
 assert.equal(keys.length,14);assert.equal(new Set(keys.map(art)).size,14);
 assert.equal(match({headline:'CPU DV Engineer'}),'cpu');assert.equal(match({targetRoles:'Embedded Systems Engineer'}),'embedded');
 for(const k of keys){
   assert.match(art(k),/^<svg/);assert.doesNotMatch(art(k),/undefined|NaN|<script/);
   for(const mode of ['light','dark']){
    ctx.CTSThemes.applyTheme(doc,{theme:k,themeMode:mode});
    assert.ok(doc.getElementById('cts-theme').textContent.includes(roles[k][mode==='light'?2:3]));
   }
 }
});
test('Theme gallery previews, cancels and saves an independent choice',async()=>{
 Element.prototype.showModal=function(){this.open=true};
 Element.prototype.close=function(){this.open=false;this.onclose?.()};
 const {ctx,doc}=setup(true);await tick();
 await doc.getElementById('themeBtn').fire('click');
 const gallery=doc.querySelector('.gallery61');
 assert.equal(gallery.querySelectorAll('.choice61').length,14);
 await gallery.querySelectorAll('.choice61')[1].fire('click');
 assert.equal(doc.documentElement.dataset.theme,'embedded');assert.equal(ctx.CTS.profile.theme,'tapeout');
 gallery.close();assert.equal(doc.documentElement.dataset.theme,'tapeout');
 ctx.Studio61.gallery();const g=doc.querySelector('.gallery61');
 await g.querySelectorAll('.choice61')[2].fire('click');await g.querySelector('footer button').fire('click');
 assert.equal(ctx.CTS.profile.theme,'software');assert.equal(JSON.parse(ctx.localStorage.getItem('cts62.sample')).profile.theme,'software');
});
test('Bulk status edits and deletion are reversible, undo respects newer edits',async()=>{
 const {ctx}=setup(true);await tick();const C=ctx.CTS;
 const before=JSON.stringify(C.jobs);C.batch(C.jobs.slice(0,3),'Rejected');await tick();
 assert.equal(C.jobs[2].status,'Rejected');C.undo();await tick();assert.equal(JSON.stringify(C.jobs),before);
 C.batch([C.jobs[0],C.jobs[3]],null);await tick();assert.equal(C.jobs.length,32);
 C.undo();await tick();assert.equal(JSON.stringify(C.jobs),before);
 C.batch([C.jobs[0]],'Applied');await tick();C.updateJob(C.jobs[0].key,{notes:'newer'});await tick();
 C.undo();assert.equal(C.jobs[0].notes,'newer');assert.equal(C.jobs[0].status,'Applied')
});
test('Backup merge preserves existing jobs and imports a v5 record once',async()=>{
 const {ctx}=setup(true);await tick();const S=ctx.CTSStore,old=ctx.CTS.jobs[0];
 const data={ctsBackup:5,jobs:[{...old,status:'Rejected'},{company:'Legacy',role:'Verification',status:'Applied'}],contacts:[{id:'legacy',name:'Test'}],profile:{name:'Other'}};
 assert.equal((await S.restore(data)).added,1);assert.equal((await S.restore(data)).added,0);
 const out=await S.snapshot();assert.equal(out.profile.name,'Sam Rivera');assert.equal(out.jobs[0].status,old.status);assert.equal(out.jobs.length,35);assert.equal(out.contacts.length,2)
});
test('Heatmap, goals, gaps and sample offer sums render',async()=>{
 const {ctx,doc}=setup(true);await tick();const C=ctx.CTS;
 assert.ok(doc.querySelectorAll('.cells61 button').length>=162);assert.equal(doc.querySelector('.goal61 progress').getAttribute('max'),'10');
 C.setTab('offers');assert.match(doc.getElementById('view').textContent,/184,500/);assert.match(doc.getElementById('view').textContent,/180,700/);
 C.setTab('insights');assert.ok(doc.querySelectorAll('.gaps61').length>0)
});
test('Sample portal records keep the latest stage and avoid duplicate jobs',async()=>{
 const {ctx}=setup(true);await tick();const A=ctx.JobSaverAppList;
 for(const source of ['Workday','LinkedIn','Greenhouse']){
 const row={company:'Example',jobIds:'JOB12345',role:'Systems Engineer',status:'Applied'};
 const first=A.merge([],[row],source);assert.equal(first.added,1);
 const next=A.merge(first.jobs,[{...row,status:'Interviewing'}],source);
 assert.equal(next.updated.length,1);assert.equal(next.jobs[0].history[0].from,'Applied');
 const end=A.merge(next.jobs,[row],source);assert.equal(end.jobs.length,1);assert.equal(end.jobs[0].status,'Interviewing')
 }
});
test('Personal mode starts empty and switching appearance never claims skills',async()=>{
 const {ctx}=setup('empty');await tick();const C=ctx.CTS;
 assert.equal(C.jobs.length,0);assert.equal(C.profile.strongSkills,'');assert.equal(C.profile.familiarSkills,'');
 assert.equal(C.profile.degree,'');assert.equal(C.profile.auth,'');assert.equal(C.profile.years,'');
 assert.equal(C.PR.isSetUp(C.profile),false);
 await C.PR.save({...C.profile,theme:'cpu'});await tick();
 assert.equal(C.profile.strongSkills,'');assert.equal(C.M.prepare(C.profile).credit.size,0);
 await C.PR.save({...C.profile,strongSkills:'Bookkeeping, Payroll',theme:'design'});await tick();
 assert.equal(C.M.prepare(C.profile).credit.size,2);assert.equal(C.PR.isSetUp(C.profile),true);
 assert.equal(ctx.localStorage.getItem('cts62.sample'),undefined)
});
test('A partial profile flags unspecified requirements for review',async()=>{
 const {ctx}=setup('empty');await tick();const C=ctx.CTS;
 const r=C.M.score({role:'Analyst',text:'Minimum qualifications:\nBachelor’s degree and 6 years of work experience required.\nWe do not offer visa sponsorship.\nMust have an active security clearance.'},{...C.profile,strongSkills:'SQL'});
 assert.equal(r.eligibility.status,'review');assert.ok(r.eligibility.flags.some(f=>f.topic==='sponsorship'&&f.status==='review'));
});
test('Skill picker adds, changes level and removes only selected skills',async()=>{
 const {ctx,doc}=setup('empty');await tick();
 ctx.Option=class{constructor(text,value){this.value=value;this.text=text}};
 ctx.Event=class{constructor(type){this.type=type}};
 const make=doc.createElement;
 doc.createElement=tag=>{const el=make(tag);el.add=opt=>{if(!el.value)el.value=opt.value};el.dispatchEvent=e=>el.fire(e.type);return el};
 vm.runInContext(fs.readFileSync(path.join(__dirname,'..','skills.js'),'utf8'),ctx);
 const host=make('section'),strong=doc.createElement('textarea'),basic=doc.createElement('textarea');
 ctx.skillPicker(host,strong,basic);
 const search=host.querySelector('input');search.value='Bookkeeping';search.oninput();
 assert.equal(strong.value,'');host.querySelector('button').onclick();assert.equal(strong.value,'Bookkeeping');
 host.querySelectorAll('select')[1].value='basic';host.querySelector('button').onclick();
 assert.equal(strong.value,'');assert.equal(basic.value,'Bookkeeping');
 host.querySelector('button').onclick();assert.equal(basic.value,'');
 await ctx.CTS.PR.save({...ctx.CTS.profile,strongSkills:'Bookkeeping'});
 await ctx.CTSStore.restore({jobs:[],profile:{name:'Other',strongSkills:'SQL'}});
 assert.equal((await ctx.CTS.PR.load()).strongSkills,'Bookkeeping')
});
