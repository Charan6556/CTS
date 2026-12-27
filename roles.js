// Role palettes and original vector illustrations. Only constants from this file are used in SVG markup.
(() => {
 const T=self.CTSThemes;
 const roles={
 cpu:['CPU Design & Verification','Microarchitecture','#006b67','#64f4d2','#061d2b',/\b(cpu|asic|verification|rtl|soc|vlsi|uvm|chip|fpga|semiconductor|hardware)\b/i],
 embedded:['Embedded Systems','Signal bench','#975000','#ffbb58','#2c180b',/embedded|firmware|robotics|iot/i],
 software:['Software Engineering','Source code','#2657b0','#86c9ff','#0b1b40',/software|developer|full.?stack|frontend|backend/i],
 ai:['AI & Machine Learning','Neural network','#7140ac','#d7adff','#241544',/machine learning|\b(ai|ml|nlp|llm)\b/i],
 data:['Data & Analytics','Data landscape','#096598','#72dcff','#05273c',/data|analyst|analytics/i],
 cloud:['Cloud & DevOps','Cloud infrastructure','#325da0','#b7ccff','#112c56',/cloud|devops|site reliability|platform engineer/i],
 security:['Cybersecurity','Network perimeter','#206a36','#98f7ac','#082d24',/security|cyber/i],
 design:['UX & Product Design','Bézier curves','#ab356a','#ffacda','#451739',/ux|ui design|product design|graphic/i],
 product:['Product & Project Management','Roadmap','#8c4821','#ffac82','#41211e',/manager|management|product owner/i],
 finance:['Finance & Accounting','Market chart','#176e51','#8cf1c6','#103332',/finance|financial|account|banking/i],
 mechanical:['Mechanical Engineering','Precision assembly','#46576d','#c0e3ff','#152638',/mechanical|industrial|manufacturing|aerospace/i],
 health:['Healthcare','Heart rhythm','#a22c44','#ff9fba','#43172d',/health|clinical|nurs|medic/i],
 marketing:['Marketing & Sales','Audience reach','#923e16','#ffc58b','#401623',/market|sales|growth/i],
 research:['Science & Research','Orbital motion','#4445a0','#abbaff','#161b48',/research|scientist|physics|chemistry/i]
 };
 for(const [key,[name,blurb,accent,glow,base]] of Object.entries(roles)){
   T.THEMES[key]={name,blurb,fonts:T.THEMES.tapeout.fonts,
    light:{...T.THEMES.tapeout.light,accent,ink:base,muted:'#556474',line:'#dce4ea',raise:'#f6f9fb'},
    dark:{...T.THEMES.tapeout.dark,accent:glow,bg:'#091116',surface:'#111c25',raise:'#192834',line:'#2a3a47',ink:'#eff7fa',muted:'#a0b3c1'}};
 }
 const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
 const line=(d,attr='')=>'<path d="'+d+'" '+attr+'/>';
 const rect=(x,y,w,h,r=3,a=.12)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="currentColor" fill-opacity="'+a+'"/>';
 const dot=(x,y,r=3)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="currentColor"/>';
 const group=(transform,body)=>'<g transform="'+transform+'">'+body+'</g>';
 const pulse=d=>line(d,'class="pulseLine" stroke-width="2.4"');
 function art(key){
 let drawing='';
 switch(key){
 case 'cpu':{
 const bus=repeat(4,i=>group('rotate('+90*i+' 0 0)',repeat(10,j=>{
 const x=j*10-45,d='M'+x+' -49v-22l'+(x*.7)+' -22v-46';
 return line(d,'opacity=".45"')+dot(x*1.7,-93,1.6)+(j%3===1?pulse(d):'')+rect(x-2,-65,4,9,1,.55)
 })));
 const die=rect(-59,-59,118,118,8,.1)+rect(-48,-48,96,96,4,.22)+repeat(4,i=>group('translate('+(-42+i%2*44)+' '+(-42+Math.floor(i/2)*44)+')',rect(0,0,40,40,2,.18)+rect(4,4,21,21,1,.42)+repeat(4,j=>line('M29 '+(6+j*5)+'h7 M4 '+(28+j*2.5)+'h32'))));
 drawing=group('translate(180 87) scale(1 .62) rotate(45)',bus+repeat(5,i=>group('translate('+i*2+' '+i*2+')',rect(-59,-59,118,118,8,.08)))+die);
 break}
 case 'embedded':case 'health':{
 const d=key==='health'?'M6 94h72l9-13 10 13h29l14 17 17-80 17 115 15-52h23q16-33 35 0h104':'M8 65h30V33h45v32h44V33h44v32h45V33h44v32h44V33h41 M8 130h79V96h88v34h85V96h88';
 drawing=repeat(14,i=>line('M'+(i*25+14)+' 20v140','opacity=".18"'))+repeat(7,i=>line('M8 '+(25+i*21)+'h342','opacity=".18"'))+line(d,'stroke-width="2"')+pulse(d);break}
 case 'software':drawing=rect(67,18,225,144,10)+line('M67 43h225')+repeat(3,i=>dot(82+i*10,31,2))+repeat(7,i=>line('M'+(87+(i%3)*13)+' '+(57+i*13)+'h'+[101,74,110,66,82,42,54][i],'stroke-width="5" opacity=".55"'))+group('translate(247 112)',rect(-48,-33,96,66,9,.6)+line('M-18 -12l-14 12 14 12 M18 -12l14 12-14 12 M6 -19l-12 38','stroke="white" stroke-width="4"'));break;
 case 'ai':{
 const n=[3,5,4,2],y=(i,j)=>90+26*(j-(n[i]-1)/2);
 drawing=repeat(3,i=>repeat(n[i],j=>repeat(n[i+1],k=>{const d='M'+(56+83*i)+' '+y(i,j)+'L'+(139+83*i)+' '+y(i+1,k);return line(d,'opacity=".32"')+(j===1&&k===1?pulse(d):'')})))+repeat(4,i=>repeat(n[i],j=>dot(56+83*i,y(i,j),5)));break}
 case 'data':drawing=repeat(16,i=>line('M15 '+(98+i*4)+'q45 -65 90 -20t83 -13t78 -6t82 -28','opacity="'+(.3+i*.04)+'"'))+repeat(4,i=>dot([58,144,217,313][i],[70,90,38,54][i],4));break;
 case 'cloud':drawing=repeat(3,i=>group('translate(0 '+i*29+')',line('M74 53L180 13l106 40-106 40Z','fill="currentColor" fill-opacity=".12"')+line('M74 53v10l106 40 106-40V53')+repeat(4,j=>dot(94+9*j,66+j*3.5,1.5))))+pulse('M180 11v152');break;
 case 'security':drawing=repeat(4,i=>'<circle cx="180" cy="89" r="'+(29+i*17)+'" opacity=".35"/>')+line('M180 28l52 20v33q0 43-52 71-52-28-52-71V48Z','fill="currentColor" fill-opacity=".15" stroke-width="2"')+line('M155 87l18 18 34-38','stroke-width="6"')+pulse('M22 90h92 M246 90h92');break;
 case 'design':drawing=rect(80,20,201,139,0,.04)+line('M36 117L139 5 M222 173L318 55','stroke-dasharray="4 4"')+line('M36 117C139 5 222 173 318 55','stroke-width="4"')+repeat(4,i=>rect([75,276,75,276][i],[15,15,154,154][i],10,10,0,.8))+dot(139,5)+dot(222,173)+dot(36,117,6)+dot(318,55,6);break;
 case 'product':drawing=repeat(7,i=>line('M'+(54+42*i)+' 21v135','opacity=".35"'))+repeat(4,i=>rect(48+i*46,30+i*32,98+i*5,19,9,.16+i*.15))+pulse('M180 9v162');break;
 case 'finance':drawing=repeat(14,i=>{let y=114-6*i+Math.sin(i*1.3)*17;return line('M'+(35+i*22)+' '+(y-17)+'v60')+rect(29+i*22,y,12,24,2,i%3?.65:.05)});break;
 case 'mechanical':drawing=group('translate(180 90)',repeat(16,i=>group('rotate('+i*22.5+')',line('M-12 -59L-8 -75H8L12 -59')))+repeat(3,i=>'<circle r="'+[21,40,60][i]+'"/>')+repeat(8,i=>group('rotate('+i*45+')',dot(0,50,4)))+line('M-131 0h262 M0 -86v172','stroke-dasharray="8 4"'));break;
 case 'marketing':drawing=repeat(5,i=>'<circle cx="150" cy="91" r="'+(15+i*15)+'"/>')+line('M150 91L259 24l-4 26-20-14 24-12','stroke-width="4"')+dot(150,91,5);break;
 default:drawing=repeat(3,i=>'<ellipse cx="180" cy="90" rx="109" ry="28" transform="rotate('+(-40+i*40)+' 180 90)"/>')+dot(180,90,10)+dot(289,90,5)+dot(96,20,5);
 }
 return '<svg aria-hidden="true" viewBox="0 0 360 180" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">'+drawing+'</svg>'
 }
 function match(p){const str=[p.targetRoles,p.headline].join(' ');return Object.keys(roles).find(k=>roles[k][5].test(str))||null}
 self.RoleArt={roles,art,match};
 if(typeof document!=='undefined' && document.body?.classList.contains('options') && document.getElementById('welcomeRestore')){
  const select=document.querySelector('[data-k="theme"]');
  for(const [key,[name]] of Object.entries(roles))select.add(new Option(name,key))
 }
})();
