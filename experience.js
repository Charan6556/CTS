(() => {
 const C=self.CTS,T=self.CTSThemes,{roles,art,match}=self.RoleArt;
 const {h,$,today,plusDays,openDrawer,fmt,toast}=C;
 const button=(txt,fn,cl='quiet')=>h('button',{class:cl,onclick:fn},txt);
 const save=async patch=>{try{await C.PR.save({...C.profile,...patch});return true}catch(e){toast('Could not save settings. Check browser storage.');return false}};
 const keys=Object.keys(roles);
 const paint=(node,k)=>{
  const r=roles[k]||['','','#7c2740','#ffd5e2','#391323'];
  for(const [i,v] of ['--brand','--glow','--deep'].entries())node.style.setProperty(v,r[i+2]);
 };
 function graphic(k){
  const el=h('div',{class:'roleArt'});el.innerHTML=art(k);return el
 }
 function gallery(){
  const panel=h('dialog',{class:'gallery61','aria-label':'Customize workspace'});
  const p={...C.profile},suggested=match(p);
  const sample=h('div',{class:'sample61'}),swatches=[];
  function preview(){
    T.applyTheme(document,p);paint(sample,p.theme);
    const t=T.resolve(p.theme,p);
    sample.replaceChildren(h('div',null,h('small',null,'WORKSPACE PREVIEW'),h('h2',null,t.name),h('span',null,t.blurb)),graphic(p.theme));
    for(const [el,key,val] of swatches)el.setAttribute('aria-pressed',String(p[key]===val));
  }
  function pick(key,val,txt,cl){
   const b=button(txt,()=>{p[key]=val;preview()},cl);swatches.push([b,key,val]);return b
  }
  const group=(name,key,values)=>h('div',{class:'group61'},h('strong',null,name),values.map(v=>pick(key,v,v)));
  const roleCards=[suggested,...keys.filter(k=>k!==suggested)].filter(Boolean).map(k=>{
    const b=pick('theme',k,[graphic(k),h('strong',null,roles[k][0])],'choice61');paint(b,k);return b
  });
  panel.append(h('div',{class:'spread'},h('h2',null,'Workspace style'),button('Cancel',()=>panel.close())),
    sample,h('div',{class:'settings61'},group('Display','themeMode',['auto','light','dark']),group('Motion','motion',['full','subtle','off'])),
    h('h3',null,'Choose a role'),h('div',{class:'choices61'},roleCards),
    h('h3',null,'Classic themes'),h('div',{class:'group61'},T.ORDER.map(k=>pick('theme',k,T.THEMES[k].name))),
    h('footer',null,h('span',null,'Changes only affect appearance.'),button('Apply theme',async()=>{
      if(await save({theme:p.theme,themeMode:p.themeMode,motion:p.motion})){panel.close();toast('Workspace style saved')}
    },'btn')));
  panel.onclose=()=>{T.applyTheme(document,C.profile);panel.remove()};
  document.body.append(panel);preview();panel.showModal()
 }
 $('themeBtn').addEventListener('click',gallery);
 function hero(){
  const k=C.profile.theme,r=roles[k],name=C.PR.firstName(C.profile);
  const count=C.jobs.filter(C.isDue).length;
  const el=h('section',{class:'hero61'},
   h('div',{class:'lead61'},h('small',null,new Date().toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'})),
    h('h2',null,name?'Welcome back, '+name+'.':'Your job search'),
    h('div',{class:'heroActions'},button(count?count+' follow-up'+(count===1?'':'s')+' due →':'Explore Fit Lab →',()=>count?C.focusPipeline('due'):C.setTab('lab')),button('Customize',customize))),
   h('button',{class:'switch61',onclick:gallery,'aria-label':'Choose a role theme'},graphic(k),h('span',null,(r?r[0]:T.resolve(k,C.profile).name)+'  ↗')));
  paint(el,k);return el
 }
 function customize(){
  const d=h('dialog',{class:'commands'}),hidden=new Set(C.profile.hiddenWidgets||[]);
  const goal=h('input',{type:'number',min:1,max:999,required:true,value:C.profile.weeklyGoal||10});
  d.append(h('h2',null,'Overview settings'),h('label',null,'Weekly application goal',goal));
  ['Activity chart','Next up','Recent jobs','Current stages','Activity heatmap'].forEach(label=>{
   const input=h('input',{type:'checkbox',checked:!hidden.has(label),onchange:()=>input.checked?hidden.delete(label):hidden.add(label)});
   d.append(h('label',{class:'widget61'},input,label))
  });
  d.append(button('Cancel',()=>d.close()),button('Save layout',async()=>{
    const n=Number(goal.value);if(!Number.isInteger(n)||n<1||n>999){goal.focus();goal.reportValidity();return}
    if(await save({weeklyGoal:n,hiddenWidgets:[...hidden]}))d.close()
  },'btn'));
  d.onclose=()=>d.remove();document.body.append(d);d.showModal()
 }
 function goalMap(){
   const start=plusDays(-((new Date().getDay()+6)%7)),goal=C.profile.weeklyGoal||10;
   const applied=new Map();
   for(const j of C.jobs)if(j.applied){if(!applied.has(j.applied))applied.set(j.applied,[]);applied.get(j.applied).push(j)}
   const week=C.jobs.filter(j=>j.applied>=start&&j.applied<=today()).length;
   const detail=h('div',{class:'dayDetail','aria-live':'polite'}),cells=[];
   const offset=(new Date().getDay()+6)%7;
   for(let i=-offset-7*23;i<7-offset;i++){
    if(i>0){cells.push(h('span'));continue}
    const date=plusDays(i),jobs=applied.get(date)||[],desc=fmt(date)+' · '+jobs.length+' applied';
    cells.push(h('button',{'aria-label':desc,title:desc,style:{'backgroundColor':'color-mix(in srgb,var(--accent) '+[0,35,55,75,100][Math.min(4,jobs.length)]+'%,var(--line))'},onclick:()=>detail.replaceChildren(h('div',{class:'spread'},desc,button('Close',()=>detail.replaceChildren())),...jobs.map(j=>button(j.company+' · '+j.role,()=>openDrawer(j.key))))}))
   }
   return h('section',{class:'tile heat61'},h('div',{class:'goal61'},h('small',null,'THIS WEEK'),h('strong',null,week+' / '+goal),h('progress',{value:Math.min(week,goal),max:goal,'aria-label':'Weekly goal'}),button('Edit goal',customize)),
    h('div',null,h('div',{class:'spread'},h('h3',null,'Applications'),h('small',null,'24 weeks · Mon – Sun')),h('div',{class:'cells61'},cells),detail))
 }
 const grouped=new Set();
 function bulk(p,rows){
   const status=h('select',{'aria-label':'New status'},C.STATUSES.map(st=>h('option',{value:st},st)));
   const bar=h('div',{class:'bulk61'}),label=h('span');
   const selected=()=>rows.filter(j=>grouped.has(j.key));
   function refresh(){label.textContent=selected().length+' selected';apply.disabled=remove.disabled=!selected().length}
   const apply=button('Update status',()=>{const jobs=selected();if(jobs.length&&confirm('Move '+jobs.length+' jobs to '+status.value+'?')){grouped.clear();C.batch(jobs,status.value)}});
   const remove=button('Delete',()=>{const jobs=selected();if(jobs.length&&confirm('Delete '+jobs.length+' jobs?')){grouped.clear();C.batch(jobs,null)}});
   bar.append(button('Select visible',()=>{rows.forEach(j=>grouped.add(j.key));C.renderView()}),button('Clear',()=>{grouped.clear();C.renderView()}),label,status,apply,remove);refresh();p.append(bar);
   return j=>h('label',{class:'compare-check',onclick:e=>e.stopPropagation()},h('input',{type:'checkbox',checked:grouped.has(j.key),onkeydown:e=>e.stopPropagation(),onchange:e=>{e.target.checked?grouped.add(j.key):grouped.delete(j.key);refresh()}}),'Select')
 }
 C.addInsight(card=>{
   const bySkill=new Map();
   for(const j of C.jobs)for(const skill of new Set((C.fitOf(j)?.gaps||[]).map(g=>g.label))){
     if(!bySkill.has(skill))bySkill.set(skill,[]);bySkill.get(skill).push(j)
   }
   const sorted=[...bySkill].sort((a,b)=>b[1].length-a[1].length).slice(0,12);
   card('Recurring skill gaps','Each requirement counts once per job. Expand to see the matching roles.',sorted.length?sorted.map(([name,jobs])=>h('details',{class:'gaps61'},h('summary',null,name+' · '+jobs.length),jobs.map(j=>button(j.company+' · '+j.role,()=>openDrawer(j.key))))):'No gaps detected. Add your skills and job descriptions to analyze them.')
 });
 const fields=['Base salary','Annual bonus','Year-one equity value','Signing bonus','Relocation benefit'];
 C.addDrawer(j=>{
   const boxes=fields.map((label,i)=>h('input',{type:'number',min:'0',step:'any',placeholder:'USD',value:j.packageUSD?.[i]??''}));
   return {el:h('div',{class:'dsec'},h('h3',null,'Offer details · USD'),h('div',{class:'dgrid'},boxes.map((b,i)=>h('label',null,fields[i],b)))),patch:()=>({packageUSD:boxes.map(b=>b.value===''?null:Math.max(0,Number(b.value)||0))})}
 });
 C.addTab('offers',p=>{
   const jobs=C.jobs.filter(j=>j.status==='Offer'||j.packageUSD?.some(v=>v!=null));
   const money=n=>n==null?'—':n.toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0});
   p.append(h('p',{class:'sub'},'Open a job and fill in Offer details. Totals include the values entered for year one. Blank fields are excluded. Equity is an estimate.'),
    h('div',{class:'companyGrid'},jobs.length?jobs.map(j=>{
      const vals=j.packageUSD||[],known=vals.some(v=>v!=null);
      return h('div',{class:'tile'},h('h3',null,j.company),h('p',null,j.role),fields.map((label,i)=>h('div',{class:'spread'},label,h('strong',null,money(vals[i])))),h('hr'),h('div',{class:'spread'},'Year one',h('strong',null,known?money(vals.reduce((a,b)=>a+(b||0),0)):'—')),button('Edit offer →',()=>openDrawer(j.key)))
    }):button('Choose a job from Pipeline →',()=>C.focusPipeline('all'))))
 });
 C.addRender(()=>{const e=$('due61');if(e)e.textContent=C.jobs.filter(C.isDue).length||''});
 self.Studio61={hero,goalMap,bulk,gallery}
})();
