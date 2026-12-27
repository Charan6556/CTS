(()=>{
 const {roles,art}=self.RoleArt,$=id=>document.getElementById(id);
 function colors(target,k){['--brand','--glow','--deep'].forEach((v,i)=>target.style.setProperty(v,roles[k][i+2]))}
 function show(k){
  colors(document.body,k);$('name').textContent=roles[k][0];$('scene').innerHTML=art(k);
  $('role').value=k;$('try').href='dashboard.html?demo&role='+k+'#home';
  for(const b of $('choices').children)b.setAttribute('aria-pressed',String(k===b.dataset.key))
 }
 for(const [k,[name]] of Object.entries(roles)){
   $('role').add(new Option(name,k));
   const b=document.createElement('button');b.className='choice61';b.dataset.key=k;colors(b,k);
   b.innerHTML='<div class="roleArt">'+art(k)+'</div><strong></strong>';b.lastChild.textContent=name;
   b.onclick=()=>{show(k);document.querySelector('article').scrollIntoView({block:'nearest'})};$('choices').append(b)
 }
 $('role').onchange=e=>show(e.target.value);show('product')
})();
