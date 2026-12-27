// Suggestions are independent from the profile. Only explicit selections write a skill.
self.skillPicker=function(host,strong,basic){
 const make=(tag,label)=>{const e=document.createElement(tag);if(label)e.textContent=label;return e};
 const fields=self.JobMatch.fields,all=[...new Set([...Object.values(fields).flat(),...self.JobMatch.DICT.map(t=>t[0])])];
 const field=make('select'),level=make('select'),search=make('input'),list=make('div'),hint=make('small');
 host.className='picker62';field.setAttribute('aria-label','Browse skills by field');
 for(const k of [...Object.keys(fields),'All fields'])field.add(new Option(k,k));
 level.setAttribute('aria-label','Skill level');level.add(new Option('Add as strong','strong'));level.add(new Option('Add as basic','basic'));
 search.type='search';search.placeholder='Find a skill across all fields';search.setAttribute('aria-label',search.placeholder);
 const controls=make('div');controls.append(field,level);
 host.append(controls,search,list,hint);
 const lines=el=>el.value.split(/\n/).flatMap(l=>l.includes('=')?[l]:l.split(/[,;]/)).map(l=>l.trim()).filter(Boolean);
 const key=v=>v.split('=')[0].trim().toLowerCase();
 function draw(){
  const q=search.value.trim().toLowerCase(),items=q?all.filter(s=>s.toLowerCase().includes(q)):fields[field.value]||all;
  list.replaceChildren();
  const saved=[strong,basic].map(e=>lines(e).map(key));
  for(const skill of items.slice(0,32)){
   const b=make('button'),idx=saved.findIndex(a=>a.includes(key(skill)));
   b.type='button';b.textContent=skill+(idx<0?'':idx===0?' · Strong':' · Basic');
   b.setAttribute('aria-pressed',String(idx>=0));
   b.onclick=()=>{
    const to=level.value==='basic'?1:0,source=idx<0?skill:lines([strong,basic][idx]).find(l=>key(l)===key(skill));
    [strong,basic].forEach((el,i)=>{
      const values=lines(el).filter(l=>key(l)!==key(skill));
      if(to===i&&idx!==to)values.push(source);
      el.value=values.join('\n');
    });
    strong.dispatchEvent(new Event('input',{bubbles:true}));draw()
   };
   list.append(b)
  }
  hint.textContent=items.length?(items.length>32?'Showing 32 suggestions. Narrow your search. ':'')+'Click a skill to add it or change its level. Click again at the same level to remove it.':'No suggestion found. Enter your own skill below.'
 }
 field.onchange=()=>{search.value='';draw()};search.oninput=draw;search.onkeydown=e=>{if(e.key==='Enter')e.preventDefault()};
 strong.addEventListener('input',draw);basic.addEventListener('input',draw);draw();return draw
};
