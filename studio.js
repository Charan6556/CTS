(()=>{
const C=self.CTS,{h,s,$,today,plusDays,iso,fmt,openDrawer,setTab,renderView}=C;
const paths={
offers:'M3 7h18v13H3z M8 7V4h8v3 M3 12h18 M11 11h2v3h-2z',
home:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
pipeline:'M3 5h18v14H3z M3 10h18 M3 15h18 M9 5v14',
board:'M3 4h4v14H3z M10 4h4v9h-4z M17 4h4v16h-4z',
calendar:'M3 5h18v16H3z M7 3v4 M17 3v4 M3 10h18 M8 14h2 M14 14h2',
people:'M16 21v-2a6 5 0 0 0-12 0v2 M14 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M17 4q6 3 0 7 M18 15q4 1 3 6',
insights:'M3 3v18h18 M7 16v-4 M12 16V5 M17 16V9',
interviews:'M3 5h12v14H3z M15 10l6-4v12l-6-4z',
statuses:'M21 12a9 9 0 1 1-5-8 M8 11l4 4L21 5',
capture:'M3 7h4l2-3h6l2 3h4v13H3z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
lab:'M9 3h6 M10 3v7L4 20h16l-6-10V3 M8 14h8',
compare:'M3 4h7v16H3z M14 4h7v16h-7z',
companies:'M3 21h18 M5 21V3h10v18 M15 10h5v11 M9 7h2 M9 11h2 M9 15h2'};
const icon=k=>{const svg=s('svg',{viewBox:'0 0 24 24',width:18,height:18,fill:'none',stroke:'currentColor','stroke-linecap':'round','stroke-linejoin':'round','stroke-width':1.7,'aria-hidden':true});svg.append(s('path',{d:paths[k]}));return svg};
const btn=(label,action,cls='quiet')=>h('button',{class:cls,onclick:action},label);
const tabs=$('tabs'),company=btn('Companies',()=>setTab('companies'),'tab');
company.dataset.tab='companies';company.setAttribute('role','tab');tabs.querySelector('[data-tab=board]').after(company);
const all=[...tabs.querySelectorAll('.tab')];
if(tabs.querySelector('[data-tab=capture]').hidden && C.tab==='capture')setTab('home');
all.forEach(t=>{t.title=t.firstChild.textContent;t.setAttribute('aria-label',t.title);t.prepend(icon(t.dataset.tab))});
for(const [k,title] of [['home','Workspace'],['people','Relationships'],['statuses','Tools']])tabs.querySelector('[data-tab='+k+']').before(h('small',{class:'groupTitle'},title));
$('toggleNav').onclick=()=>document.body.classList.toggle(innerWidth<860?'mobileOpen':'slim');
const command=btn('⌘ K',palette,'quiet shortcut');command.title='Search and navigate';$('q').parentElement.after(command);
const dlg=h('dialog',{class:'commands'});document.body.append(dlg);
function palette(){
 const input=h('input',{placeholder:'Find a job, page or action…','aria-label':'Command search'}),list=h('div');
 const choices=[['Add job',()=>$('addBtn').click()],['Edit profile',()=>$('profileBtn').click()],...all.filter(t=>!t.hidden).map(t=>[t.title,()=>t.click()]),...C.jobs.map(j=>[j.company+' · '+j.role,()=>openDrawer(j.key)])];
 function draw(){list.replaceChildren(...choices.filter(([n])=>n.toLowerCase().includes(input.value.toLowerCase())).slice(0,16).map(([n,fn])=>btn(n,()=>{dlg.close();fn()})));if(!list.children.length)list.textContent='No results'}
 input.oninput=draw;input.onkeydown=e=>{if(e.key==='Enter')list.querySelector('button')?.click();if(e.key==='ArrowDown')list.querySelector('button')?.focus()};
 dlg.replaceChildren(input,list,btn('Close · Esc',()=>dlg.close()));draw();dlg.showModal();input.focus()
}
addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();if(!dlg.open&&!$('drawer').classList.contains('open'))palette()}if(e.key==='Escape')document.body.classList.remove('mobileOpen')});
const title=(text,right)=>h('div',{class:'spread'},h('h3',null,text),right);
const card=(...kids)=>h('div',{class:'tile'},...kids);
const row=(j,info,tag)=>h('button',{class:'jobLink',onclick:()=>openDrawer(j.key)},h('b',{class:'initial'},(j.company||'?').split(/\s+/).slice(0,2).map(v=>v.charAt(0)).join('').toUpperCase()),h('span',null,h('strong',null,j.company),h('small',null,info)),h('em',null,tag));
const events=()=>C.jobs.flatMap(j=>[...(j.interviews||[]).filter(x=>x.date).map(x=>({j,date:x.date.slice(0,10),label:(x.date.slice(11,16)+' '+x.stage).trim(),iv:true})),...(j.followUp&&C.isOpen(j)?[{j,date:j.followUp,label:'Follow up'}]:[])]).sort((a,b)=>a.date.localeCompare(b.date));
const empty=t=>h('p',{class:'sub'},t);
let range=14,month=new Date();month.setDate(1);
function chart(){
 const dates=Array.from({length:range},(_,i)=>plusDays(i-range+1)),counts=dates.map(d=>C.jobs.filter(j=>j.applied===d).length);
 const peak=Math.max(1,...counts),out=h('div',{class:'dayDetail','aria-live':'polite'});
 const bars=dates.map((d,i)=>{
 const matches=C.jobs.filter(j=>j.applied===d);
 const b=h('button',{class:'barDay',title:fmt(d)+' · '+counts[i]+' applications',onclick:()=>{out.replaceChildren(title(fmt(d)+' · '+counts[i]+' applications',btn('Close',()=>out.replaceChildren())),...matches.map(j=>row(j,j.role,j.status)))}},h('i',{style:{height:Math.max(2,counts[i]/peak*94)+'%'}}),h('small',null,i%Math.ceil(range/6)===0?fmt(d):''));return b});
 return card(title('Application activity',h('div',{class:'ranges'},[7,14,30].map(n=>btn(n+'D',()=>{range=n;renderView()},range===n?'quiet active':'quiet')))),h('div',{class:'number'},counts.reduce((a,b)=>a+b,0),h('small',null,' applications in '+range+' days')),h('div',{class:'plot'},bars),out);
}
C.addTab('home',p=>{
 const jobs=C.jobs, interviews=jobs.filter(j=>j.status==='Interviewing'),offers=jobs.filter(j=>j.status==='Offer'),due=jobs.filter(C.isDue);
 const metrics=[['Tracked jobs',jobs.length,()=>C.focusPipeline('all'),'pipeline'],['Interviews',interviews.length,()=>C.byStatus('Interviewing'),'interviews'],['Offers',offers.length,()=>C.byStatus('Offer'),'statuses'],['Follow-ups due',due.length,()=>C.focusPipeline('due'),'calendar']];
 const hidden=C.profile.hiddenWidgets||[];
 p.append(self.Studio61.hero());
 if(!jobs.length)p.append(card(title('Get started'),empty('Select your skills or enter your own, then paste a job description in Fit Lab. You can also restore a CTS backup.'),btn('Set up my skills',()=>$('profileBtn').click(),'btn'),btn('Try Fit Lab',()=>setTab('lab')),btn('Choose a theme',self.Studio61.gallery),btn('Restore backup',()=>$('importBtn').click())));
 p.append(h('div',{class:'metrics'},metrics.map(([label,n,fn,k])=>h('button',{class:'tile metric',onclick:fn},h('span',null,icon(k),label),h('strong',null,n),h('i',null,'↗')))));
 const upcoming=events().filter(x=>x.date>=today()||!x.iv).sort((a,b)=>Number(b.iv&&b.date<=plusDays(1))-Number(a.iv&&a.date<=plusDays(1))).slice(0,4);
 const schedule=card(title('Next up',btn('Calendar →',()=>setTab('calendar'))),upcoming.length?upcoming.map(x=>row(x.j,x.label,x.date===today()?'Today':fmt(x.date))):empty('No upcoming interviews or follow-ups.'));
 const recent=[...jobs].sort((a,b)=>(b.updated||b.applied||b.created||'').localeCompare(a.updated||a.applied||a.created||'')).slice(0,5);
 const stages=C.STATUSES.map(st=>[st,jobs.filter(j=>j.status===st).length]).filter(x=>x[1]).sort((a,b)=>b[1]-a[1]);
 p.append(h('div',{class:'split6'},!hidden.includes('Activity chart')&&chart(),!hidden.includes('Next up')&&schedule,!hidden.includes('Recent jobs')&&card(title('Recent jobs',btn('Pipeline →',()=>C.focusPipeline('all'))),recent.length?recent.map(j=>row(j,j.role,j.status)):empty('Your saved jobs will appear here.')),!hidden.includes('Current stages')&&card(title('Current stages',btn('Board →',()=>setTab('board'))),stages.length?stages.map(([st,n])=>h('button',{class:'stage',onclick:()=>C.byStatus(st)},st,h('i',null,h('b',{style:{width:n/stages[0][1]*100+'%'}})),n)):empty('Add a job to start tracking.'))));
 if(!hidden.includes('Activity heatmap'))p.append(self.Studio61.goalMap());
});
C.addTab('calendar',p=>{
 const list=events(),grid=h('div',{class:'monthGrid'}),move=n=>{month.setMonth(month.getMonth()+n);renderView()};
 grid.append(...'Sun Mon Tue Wed Thu Fri Sat'.split(' ').map(d=>h('small',null,d)));
 for(let i=0;i<month.getDay();i++)grid.append(h('div'));
 for(let i=1;i<=new Date(month.getFullYear(),month.getMonth()+1,0).getDate();i++){
 const date=iso(new Date(month.getFullYear(),month.getMonth(),i));
 grid.append(h('div',{class:date===today()?'now':''},i,list.filter(x=>x.date===date).map(x=>btn(x.j.company+' · '+x.label,()=>openDrawer(x.j.key),x.iv?'event ivEvent':'event'))))
 }
 p.append(card(title(month.toLocaleDateString('en-US',{month:'long',year:'numeric'}),h('div',null,btn('‹',()=>move(-1)),btn('Today',()=>{month=new Date();month.setDate(1);renderView()}),btn('›',()=>move(1)))),h('div',{class:'monthScroll'},grid)));
});
C.addTab('companies',p=>{
 const groups=new Map();
 for(const j of C.jobs){const k=j.company.trim().toLowerCase();if(!groups.has(k))groups.set(k,[]);groups.get(k).push(j)}
 p.append(h('div',{class:'companyGrid'},groups.size?[...groups.values()].sort((a,b)=>b.length-a.length).map(group=>card(title(group[0].company,String(group.length)),group.map(j=>row(j,j.role,j.status)))):empty('Save your first job to see companies here.')))
});
C.addDrawer(j=>({el:h('div',{class:'dsec'},h('h3',null,'Application timeline'),h('div',{class:'timeline61'},j.applied?empty(j.applied+' · Applied'):null,...(j.interviews||[]).filter(x=>x.date).map(x=>empty(x.date.slice(0,10)+' · '+x.stage)),...(j.history||[]).map(x=>empty(x.at.slice(0,10)+' · '+x.from+' → '+x.to)),!j.history?.length&&!j.applied?empty('New status changes appear here.'):null))}));
$('csv').onclick=()=>{
 const fields=['company','role','jobIds','status','source','applied','followUp','resume','contact','notes','url'];
 const quote=x=>'"'+String(x??'').replace(/^([\s]*[=+@-])/, "'$1").replaceAll('"','""')+'"';
 const a=h('a',{download:'cts-'+today()+'.csv',href:URL.createObjectURL(new Blob([[fields,...C.jobs.map(j=>fields.map(f=>j[f]))].map(r=>r.map(quote).join(',')).join('\r\n')],{type:'text/csv'}))});a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
};
C.addRender(()=>{document.querySelector('.top h1').textContent=all.find(t=>t.dataset.tab===C.tab)?.title||'CTS';document.body.dataset.page=C.tab});
if(C.profile){C.renderAll();all.forEach(t=>t.setAttribute('aria-selected',String(t.dataset.tab===C.tab)))}
})();
