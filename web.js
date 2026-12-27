// Browser preview only. The extension always uses native Chrome APIs.
if (location.protocol !== 'chrome-extension:') {
  const demo = new URLSearchParams(location.search).has('demo');
  let vault;
  try { vault=localStorage;vault.getItem('cts62.sample') }catch(e){
    const memory=new Map();
    vault={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)};
    const warning=document.createElement('p');warning.textContent='Browser storage unavailable. Edits last only until you close or reload this page.';document.body.prepend(warning)
  }
  const bucket = demo ? 'cts62.sample' : 'cts6.personal';
  const day = n => {const d=new Date(); d.setDate(d.getDate()+n);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
  function sample(){
    const names=['Helio','Orchid','Nova','Vector','Cascade','Prism','Alto','Cobalt','Aster','Atlas','Lyra','Arc'];
    const titles=['Project Coordinator','Data Analyst','Marketing Associate','Customer Success Specialist','Operations Analyst','Product Designer'];
    const needs=['Project management and Budgeting','SQL and Tableau','Copywriting and Google Analytics','Customer service and Zendesk','Data analysis and Microsoft Excel','Figma and User research'];
    const jobs=Array.from({length:34},(_,i)=>{
      const company=names[i%12]+[' Group',' Labs',' Studio'][i%3], role=titles[(i+Math.floor(i/12))%6];
      const status=['Interviewing','Applied','Referred','Waiting','Applied','Rejected','Applied','Interviewing','Waiting','Applied','Rejected','Referred'][i%12];
      return {company,role,jobIds:'JOB-'+(840+i),key:company.toLowerCase()+'|job-'+(840+i),packageUSD:i===11?[145000,12000,16000,8000,3500]:i===18?[152000,9500,12200,5000,2000]:[],status:i===11||i===18?'Offer':i===33?'Planned':status,source:i%3?'Cold':'Referral',applied:i===33?'':day(-Math.floor(i*1.63)), followUp:i<6?day(i-3):'',resume:i%2?'Operations':'Analytics',reply:i%5?'':'yes',interviews:status==='Interviewing'?[{id:'iv'+i,date:day(i<10?i+1:-i)+'T10:30',stage:i?'Technical interview':'Recruiter screen',who:'Alex'}]:[],jd:'We are hiring a '+role+' to join our team. You will collaborate with colleagues to improve how we support customers and communicate results to partners.\nMinimum qualifications:\n- Experience with '+needs[i%6]+'.\nPreferred qualifications:\n- Experience with '+(i%2?'Stakeholder management':'Technical writing')+'.'};
    });
    return {jobs,profile:{name:'Sam Rivera',headline:'Demo profile',strongSkills:'Project management\nSQL\nCustomer service\nMicrosoft Excel',familiarSkills:'Budgeting\nCopywriting',theme:'tapeout',themeMode:'light'},contacts:[{id:'a',name:'Alex Morgan',company:'Helio Group',role:'Recruiter'}]};
  }
  if(demo && !vault.getItem(bucket))vault.setItem(bucket,JSON.stringify(sample()));
  const chosen=new URLSearchParams(location.search).get('role');
  if(demo && chosen && /^[a-z]+$/.test(chosen) && !['constructor','prototype'].includes(chosen)){
    const d=JSON.parse(vault.getItem(bucket));d.profile={...d.profile,theme:chosen};
    vault.setItem(bucket,JSON.stringify(d));history.replaceState(null,'','?demo'+location.hash)
  }
  const read=()=>JSON.parse(vault.getItem(bucket)||'{}'),listeners=[];
  const emit=data=>listeners.forEach(fn=>fn(Object.fromEntries(Object.entries(data).map(([k,newValue])=>[k,{newValue}])),'local'));
  addEventListener('storage',e=>{if(e.key===bucket)emit(read())});
  self.CTSWeb = {storage:{local:{get:async()=>read(),set:async data=>{
    try{vault.setItem(bucket,JSON.stringify({...read(),...data}))}catch(e){alert('Storage full. Export a backup before continuing.');throw e}
    emit(data);
  }},session:{get:async()=>({})},onChanged:{addListener:fn=>listeners.push(fn)}},
    runtime:{getURL:path=>new URL(path,location.href).href,openOptionsPage:()=>location.protocol==='file:' ? quickProfile() : location.assign('options.html'+location.search)},
    tabs:{create:({url})=>{if(/^https?:\/\//i.test(url))open(url,'_blank','noopener')}}};
  for (const id of ['backupNowBtn','shortcutsBtn','backupNow','remindNow','backupState']) document.getElementById(id)?.setAttribute('hidden','');
  document.querySelectorAll('[data-k="reminders"],[data-k="autoBackup"],[data-k="reminderHour"],[data-k="showBadge"]').forEach(e=>e.closest('label').hidden=true);
  function quickProfile(){
    const {h,profile}=self.CTS;
    const form=h('form'),dlg=h('dialog',{class:'commands profile62'});
    form.append(h('h3',null,demo?'Sample profile':'Your profile'),h('p',null,'Only skills you add are used for matching. Enter any skill, one per line or separated by commas.'));
    for(const [k,label] of Object.entries({name:'Name (optional)',headline:'Headline',strongSkills:'Strong skills',familiarSkills:'Familiar skills',projects:'Projects',targetRoles:'Target roles',years:'Experience in years'})){
      const input=h(['strongSkills','familiarSkills','projects'].includes(k)?'textarea':'input',{name:k,type:k==='years'?'number':'text',min:0,step:'any'});
      input.value=profile[k]??'';form.append(h('label',null,label,input))
    }
    const picker=h('section');const main=form.elements.strongSkills;
    main.parentElement.before(picker);self.skillPicker(picker,main,form.elements.familiarSkills);
    for(const [key,label,items] of [['degree','Degree',{none:'No degree',associate:'Associate',bachelor:'Bachelor',master:'Master',phd:'PhD'}],['auth','U.S. work authorization',{citizen:'Citizen',pr:'Permanent resident',authorized:'Authorized without sponsorship',needs:'Needs sponsorship'}],['clearance','Active security clearance',{yes:'Yes',no:'No'}]]){
      const select=h('select',{name:key},h('option',{value:''},'Not specified'),Object.entries(items).map(([value,title])=>h('option',{value},title)));
      select.value=key==='clearance'?(profile.clearance==null?'':profile.clearance?'yes':'no'):profile[key]||'';
      form.append(h('label',null,label,select))
    }
    form.append(h('div',{class:'save62'},h('button',{class:'btn',type:'submit'},'Save profile'),h('button',{type:'button',class:'quiet',onclick:()=>dlg.close()},'Cancel')));
    form.onsubmit=async e=>{e.preventDefault();const data=Object.fromEntries(new FormData(form));if(data.years!=='')data.years=Number(data.years);data.clearance=data.clearance===''?null:data.clearance==='yes';await self.CTSWeb.storage.local.set({profile:{...profile,...data}});dlg.close();self.CTS.toast('Profile saved')};
    dlg.append(form);document.body.append(dlg);dlg.onclose=()=>dlg.remove();dlg.showModal()
  }
  const nav=document.querySelector('#tabs');
  if(nav){
    const link=document.createElement('a');link.className='modeLink';link.href=demo?'?personal#home':'?demo#home';link.textContent=demo?'Exit demo · My jobs ↗':'Try sample data ↗';nav.append(link);
    if(demo){document.getElementById('profileBtn').textContent='Demo profile';const btn=document.createElement('button');btn.textContent='Reset sample data';btn.className='resetDemo';btn.onclick=()=>{if(confirm('Reset all edits in the demo?')){vault.removeItem(bucket);location.reload()}};nav.append(btn)}
    if(location.protocol==='file:')document.querySelector('[data-tab=capture]').hidden=true;
  } else {
    const a=document.createElement('a');a.href='dashboard.html'+location.search;a.textContent='← Return to '+(demo?'demo':'dashboard');a.className='modeLink';document.body.prepend(a);
  }
}
