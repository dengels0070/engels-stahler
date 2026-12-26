'use strict';
const $=s=>document.querySelector(s), stage=$('#stage'),panel=$('#panel'),modal=$('#modal'),popup=$('#popup'),controls=$('#controls'), modes=$('#modes');
const db=JSON.parse($('#archive').textContent),{people:P,records:R,events:E,places:L}=db;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icons={search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',down:'M6 9l6 6 6-6',plus:'M4 12h16M12 4v16',minus:'M4 12h16',x:'M5 5l14 14M5 19L19 5',next:'M9 5l7 7-7 7',prev:'M15 5l-7 7 7 7',fit:'M3 9V4h5M16 4h5v5M21 15v5h-5M8 20H3v-5',layers:'M2 8l10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5',fan:'M2 12A10 10 0 0 1 22 12L12 20zM6 5l6 15 6-15M12 2v18',save:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',info:'M3 4h18v16H3zM14 4v16',edit:'M3 21l5-1L21 7l-4-4L4 16zM14 6l4 4',back:'M20 12H4m7-7-7 7 7 7'};
const icon=k=>'<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[k]+'"/></svg>';
document.querySelectorAll('[data-icon]').forEach(i=>i.innerHTML=icon(i.dataset.icon));
const btn=(a,t,c='',title='')=>'<button class="'+c+'" data-action="'+esc(a)+'" '+(title?'title="'+esc(title)+'" aria-label="'+esc(title)+'"':'')+'>'+t+'</button>';
const round=(a,i,t)=>btn(a,icon(i),'round',t);
const eraOf=e=>db.eras.findLast(x=>x[0]<=+e.year.match(/\d{4}/)[0]),eraList=(es,f)=>es.map((e,k)=>{const x=eraOf(e);return (k&&eraOf(es[k-1])===x?'':'<div class="era"><small>'+esc(x[1])+'</small><h2>'+esc(x[2])+'</h2></div>')+f(e)}).join('');
const names=ids=>ids.map(i=>P[i].short||P[i].name).join(' · '),portrait=i=>'<span class="portrait">'+(P[i].img?'<img alt="" src="'+P[i].img+'">':esc(P[i].name.split(' ').filter(s=>s[0]!=='(').map(x=>x[0]).filter((x,i,a)=>i===0||i===a.length-1).join('')))+'</span>';
const row=(i,rel='')=>btn('person:'+i,portrait(i)+'<span><b>'+esc(P[i].name)+'</b><small>'+esc([rel||relation(i),P[i].dates].filter(Boolean).join(' · '))+'</small></span>'+icon('next'),'row');
const relation=i=>{if(P[i].relation)return P[i].relation;if(!+i)return 'Relative';const level=Math.floor(Math.log2(i));return 'Great-'+'great-'.repeat(Math.max(0,level-3))+'grand'+(i%2?'mother':'father')};
const section=(s,n='')=>'<h3 class="section">'+s+'<small>'+n+'</small></h3>';
const art=r=>r.img?'<img loading="lazy" alt="'+esc(r.title)+'" draggable="false" src="'+r.img+'">':'<span class="paper"><small>'+esc(r.type)+' · '+esc(r.year)+'</small><b>'+esc(r.title)+'</b>'+esc((r.quote||r.text).slice(0,125))+((r.quote||r.text).length>125?'…':'')+'</span>';
const recordRow=r=>btn('record:'+R.indexOf(r),(r.img?'<img class="record" alt="" src="'+r.img+'">':icon('info'))+'<span><b>'+esc(r.title)+'</b><small>'+esc(r.year+' · '+r.source)+'</small></span>'+icon('next'),'row');
let view='Tree',mode='Fan chart',gmode='Gallery',tmode='Highlights',depth=99,zoom=1,x=0,y=0,dispose=null,selected='',historyStack=[],rec=0,toastTime,layout,filter='All branches';
let supportedOnly=false;
const slot=id=>P[id]?.slot||Number(id);
function supported(id){
 while(P[id]){
  if(P[id].uncertain)return false;
  id=P[id].anchor||Math.floor(slot(id)/2)
 }
 return true
}
const levels=only=>1+Math.floor(Math.log2(Math.max(...Object.keys(P).filter(i=>slot(i)&&(!only||supported(i))).map(slot))));
const maxDepth=()=>levels(supportedOnly);
const isMember=(i,b)=>b==='All branches'||(b==='Engels'?P[i].side==='e'||(+i>1&&Number(i).toString(2)[1]==='0'):P[i].side==='s'||(+i>1&&Number(i).toString(2)[1]==='1'));
const visible=r=>r.ids.some(i=>isMember(i,filter))||r.ids.includes('1');
function toast(t){clearTimeout(toastTime);$('#toast').textContent=t;$('#toast').hidden=false;toastTime=setTimeout(()=>$('#toast').hidden=true,4200)}
function closePanel(){panel.hidden=true;selected='';historyStack=[];document.querySelector('.chosen')?.classList.remove('chosen')}
function render(reset=true){
 dispose?.();dispose=null;closePanel();popup.hidden=true;stage.innerHTML='';stage.scrollTop=0;controls.innerHTML='';modes.innerHTML='';
 $('nav').innerHTML=['Tree','Artifacts','Timeline','Places','Summary'].map(v=>btn('view:'+v,v,v===view?'active':'')).join('');
 const toggle=(keys,m)=>modes.innerHTML=keys.map(k=>btn('mode:'+k,k,k===m?'active':'')).join('');
 if(view==='Tree'){tree(reset);return}
 if(view==='Summary'){stage.innerHTML='<article class="essay">'+db.essay+'</article>';controls.innerHTML=btn('print',icon('save')+' Print / PDF','glass');return}
 if(view==='Places'){stage.innerHTML='<div id="atlas" style="position:absolute;inset:0"></div>';dispose=window.mountMap($('#atlas'),Object.entries(L).map(([id,[name,lat,lon]])=>({id,name,lat,lon,count:related(id).length})).filter(p=>p.count),id=>openPanel('place:'+id));return}
 controls.innerHTML=btn('filter',filter+icon('down'),'glass');
 if(view==='Artifacts'){
  toggle(['Gallery','Index'],gmode);
  stage.innerHTML=gmode==='Gallery'?'<div class="collection gallery">'+R.filter(visible).map(r=>btn('record:'+R.indexOf(r),'<span class="art">'+art(r)+'</span><span>'+esc(r.title)+'<small>'+esc(r.year+' · '+r.type)+'</small></span>','artifact')).join('')+'</div>':'<div class="collection index">'+R.filter(visible).map(recordRow).join('')+'</div>';
 }else{
  toggle(['Highlights','Everything'],tmode);
  stage.innerHTML='<div class="timeline">'+eraList(E.filter(e=>visible(e)&&(tmode!=='Highlights'||e.story)),e=>btn(e.ref?'record:'+R.findIndex(r=>r.id===e.ref):'person:'+e.ids[0],'<span class="year">'+esc(e.year)+'</span><span class="art">'+(e.ref?art(R.find(r=>r.id===e.ref)):'')+'</span><span><h2>'+esc(e.title)+'</h2><p>'+esc(e.text)+'</p><small>'+esc(names(e.ids))+'</small></span>','moment'))+'</div>';
 }
}
function gestures(el,move,scale,click){
 const points=new Map();let last,drag=false;
 function position(){const [a,b]=points.values();return b?[(a[0]+b[0])/2,(a[1]+b[1])/2,Math.hypot(a[0]-b[0],a[1]-b[1])]:[...a,0]}
 el.onpointerdown=e=>{if(e.button!==0)return;if(!points.size)drag=false;points.set(e.pointerId,[e.clientX,e.clientY]);last=position();el.setPointerCapture(e.pointerId);$('#tip').hidden=true};
 el.onpointermove=e=>{if(!points.has(e.pointerId))return;points.set(e.pointerId,[e.clientX,e.clientY]);const p=position(),dx=p[0]-last[0],dy=p[1]-last[1];if(!drag&&Math.hypot(dx,dy)<4&&!p[2])return;drag=true;move(dx,dy);if(p[2]&&last[2])scale(p[2]/last[2],p[0],p[1]);last=p};
 el.onpointerup=e=>{points.delete(e.pointerId);if(points.size)last=position();else if(!drag)click?.(document.elementFromPoint(e.clientX,e.clientY))};
 el.onpointercancel=()=>points.clear();el.onwheel=e=>{e.preventDefault();scale(Math.exp(-Math.sign(e.deltaY)*Math.min(.28,Math.abs(e.deltaY)*.003)),e.clientX,e.clientY)};
}
function transform(){const g=$('#root');if(!g)return;g.setAttribute('transform','translate('+x+' '+y+') scale('+zoom+')');$('#pct').textContent=Math.round(zoom*100)+'%'}
function magnify(f,a=innerWidth/2,b=innerHeight/2){$('.touchhelp')?.remove();const z=Math.max(.15,Math.min(7,zoom*f));x=a-(a-x)*z/zoom;y=b-(b-y)*z/zoom;zoom=z;transform();$('#tip').hidden=true}
function fit(){
 $('.touchhelp')?.remove();
 const {minX,maxX,minY,maxY}=layout,top=innerWidth<841?112:92,bottom=innerWidth<841?147:96;
 const w=innerWidth-(innerWidth<600?16:56),h=Math.max(150,innerHeight-top-bottom);
 zoom=Math.min(w/(maxX-minX),h/(maxY-minY),1.75);
 x=innerWidth/2-(maxX+minX)*zoom/2;y=top+h/2-(minY+maxY)*zoom/2;transform()
}
function focusTree(el){
 const b=el.getBoundingClientRect(),w=b.width/zoom,h=b.height/zoom;
 const a=(b.left+b.width/2-x)/zoom,c=(b.top+b.height/2-y)/zoom;
 zoom=Math.min((innerWidth-32)/w,Math.max(160,innerHeight-255)/h,1.65);
 x=innerWidth/2-a*zoom;y=(innerHeight/2-(innerWidth<841?18:0))-c*zoom;transform();
 $('.touchhelp')?.remove();$('#tip').hidden=true
}
function tree(reset){
 const n=Math.min(depth,maxDepth()),fan=mode==='Fan chart';
 const ids=Object.keys(P).filter(i=>slot(i)&&slot(i)<2**n&&(!supportedOnly||supported(i)));
 const slots=new Set(ids.map(slot));
 controls.innerHTML=btn('gens',icon('layers')+n+'<span class="compact">generations</span>'+icon('down'),'glass','Generations')+btn('chart',icon('fan')+'<span class="compact">'+mode+'</span>'+icon('down'),'glass','Chart style')+'<div class="glass">'+round('out','minus','Zoom out')+'<button id="pct" data-action="fit" title="Fit tree"></button>'+round('in','plus','Zoom in')+'</div>'+btn('fit',icon('fit'),'glass round','Fit tree');
 const palette=['#d7cbb7','#c7dfbb','#bdcfdb','#ddc4c0'];
 const rad=d=>d*Math.PI/180,pt=(a,r)=>[Math.sin(rad(a))*r,-Math.cos(rad(a))*r];
 const arc=(a,b,r,R)=>'M'+pt(a,r)+'A'+[r,r,0,0,1,...pt(b,r)]+'L'+pt(b,R)+'A'+[R,R,0,0,0,...pt(a,R)]+'Z';
 const radius=l=>88+150*l;
 let shapes='',lines='',jumps='',branches='',bounds=[[-88,-88],[88,88]];
 const fill=(i,l=Math.floor(Math.log2(i)))=>l===1?(i==2?'#d1c4ae':'#b2c8d4'):palette[Math.floor(i/2**(l-2))%4];
 const label=(s,size,dy,c='')=>'<text y="'+dy+'" font-size="'+size+'" text-anchor="middle" class="'+c+'">'+esc(s)+'</text>';
 const coords=new Map();let line=0;
 function assign(i){const parents=[i*2,i*2+1].filter(k=>slots.has(k)),ys=parents.map(assign),y=ys.length?ys.reduce((a,b)=>a+b,0)/ys.length:line++*96;coords.set(i,[Math.floor(Math.log2(i))*254,y]);return y}
 assign(1);
 const relatives=id=>(P[id].branches||[]).filter(k=>!supportedOnly||supported(k));
 const count=id=>relatives(id).reduce((sum,k)=>sum+1+count(k),0);
 function node(id,body,cls=''){
  const p=P[id],via=p.anchor?' · '+P[p.anchor].kin[id]+' of '+P[p.anchor].name:'';
  return '<g class="sector '+cls+(p.uncertain?' uncertain':'')+'" role="button" tabindex="0" data-id="'+id+'" aria-label="'+esc(p.name+via+(p.uncertain?' · Unconfirmed link':''))+'">'+body+'</g>'
 }
 function jump(to,name,body){
  return '<g class="branch-jump" tabindex="0" role="button" data-jump="'+to+'" aria-label="'+esc(name)+'">'+body+'</g>'
 }
 for(const id of ids){
  const i=slot(id),p=P[id],l=Math.floor(Math.log2(i)),j=i-2**l,short=p.short||p.name,total=count(id);
  let body='',clr=l?fill(i):'#fefdf8',opacity=Math.max(.48,1-(l-1)*.108),badge;
  if(!fan){
   const [a,b]=coords.get(i);bounds.push([a-112,b-34],[a+112,b+34]);
   if(i>1){const [c,d]=coords.get(Math.floor(i/2));lines+='<path class="branch-link'+(p.uncertain?' proposed':'')+'" d="M'+[c+110,d]+'h17V'+b+'H'+(a-110)+'"/>'}
   body='<g transform="translate('+a+' '+b+')"><rect x="-110" y="-32" width="220" height="64" rx="12" fill="'+clr+'" fill-opacity="'+opacity+'"/>'+label(short,Math.min(21,358/short.length),p.dates?0:6)+label(p.dates||'',12,18,'sub')+'</g>';
   badge=[a,b+32];
  }else if(i===1){
   body='<circle r="87" fill="#fffef8"/><clipPath id="photo"><rect x="-32" y="-55" width="64" height="64" rx="12"/></clipPath><image x="-32" y="-55" width="64" height="64" preserveAspectRatio="xMidYMid slice" clip-path="url(#photo)" href="'+p.img+'"/>'+label(short,Math.min(22,286/short.length),35)+label(p.dates,12,53,'sub');
  }else{
   const step=210/2**l,a=-105+step*j,b=a+step,mid=(a+b)/2,r=radius(l-1),R=radius(l);
   for(let k=0;k<=16;k++)bounds.push(pt(a+step*k/16,R));
   const tangent=l<=3,angle=tangent?mid:mid+(mid<0?90:-90),space=!tangent&&total?10:0;
   const [cx,cy]=pt(mid,(r+R)/2+space),width=tangent?((r+R)/2)*rad(step)*.85:133-2*space;
   const size=Math.min([0,33,28,23,19,18,16,12][l]||10,width/(short.length*.51));
   const sub=p.dates||'',dy=sub?-1:size*.33;
   body='<path d="'+arc(a,b,r,R)+'" fill="'+clr+'" fill-opacity="'+opacity+'"/>'+
   '<g transform="translate('+cx+' '+cy+') rotate('+angle+')">'+label(short,size,dy)+label(sub,Math.min(14,size*.71),size*.79,'sub')+'</g>';
   badge=pt(mid,tangent?R-22:r);
  }
  shapes+=node(id,body);
  if(total)jumps+=jump('branch-'+id,'See '+total+' relatives of '+p.name,'<g transform="translate('+badge.join(' ')+')"><circle r="18" fill="#fffdf5" stroke="#827c6944"/>'+label('+'+total,17,5,'branch-count')+'</g>');
 }
 // Refer back to each fan sector by name. Indentation follows actual kin links,
 // including marriages and siblings, so only parents occupy ancestor slots.
 const columns=[[32,17,9],[8,4,2,5,20],[10,11],[3,6,7,13],[15,30],[31,62]]
  .map(col=>col.filter(k=>slots.has(k)&&count(k))).filter(col=>col.length);
 const top=Math.max(...bounds.map(b=>b[1]))+48,width=372;
 const center=fan?0:(Math.max(...bounds.map(b=>b[0]))+Math.min(...bounds.map(b=>b[0])))/2;
 columns.forEach((col,index)=>{
  const left=center+(index-columns.length/2)*width+10;
  let y=top;
  for(const root of col){
   const color=fill(root),name=P[root].short||P[root].name;
   let group=jump('person-'+root,'Find '+name+' in the chart','<g transform="translate(0 '+y+')"><rect width="352" height="40" rx="10" fill="'+color+'"/><text class="branch-label" x="14" y="28">'+esc(name)+'</text><text x="320" y="27" font-size="21">↑</text></g>');
   function grow(anchor,level,from){
    const x=level*23+13;
    let start=from;
    for(const id of relatives(anchor)){
     const p=P[id],name=p.short||p.name,rel=P[anchor].kin[id].replace(/^(Possible|Probable|Proposed) /,'');
     const role=rel[0].toUpperCase()+rel.slice(1),end=344,room=end-x-32-role.length*7.3;
     y+=36;
     group+='<path class="branch-link'+(p.uncertain?' proposed':'')+'" d="M'+x+','+start+'V'+(y-8)+'q0,8 8,8h9"/>';
     group+=node(id,'<g transform="translate(0 '+y+')"><rect x="'+(x+16)+'" y="-16" width="'+(336-x)+'" height="32" rx="7" fill="'+color+'" fill-opacity=".26"/><text x="'+(x+25)+'" y="7" font-size="'+Math.min(23,room/(name.length*.51))+'">'+esc(name)+'</text><text class="sub" x="'+end+'" y="5" text-anchor="end">'+esc(role)+'</text></g>','branch-node');
     start=y-8;grow(id,level+1,y+16)
    }
   }
   y+=26;grow(root,0,y+14);
   branches+='<g id="branch-'+root+'" transform="translate('+left+' 0)">'+group+'</g>';
   y+=35
  }
  bounds.push([left,top],[left+352,y-20])
 });
 layout={minX:Math.min(...bounds.map(a=>a[0])),maxX:Math.max(...bounds.map(a=>a[0])),minY:Math.min(...bounds.map(a=>a[1])),maxY:Math.max(...bounds.map(a=>a[1]))};
 stage.innerHTML='<div class="canvas"><svg width="100%" height="100%"><g id="root"><g id="ancestors">'+lines+shapes+'</g>'+jumps+branches+'</g></svg></div>';
 stage.insertAdjacentHTML('beforeend',btn('gens',supportedOnly?'Show unconfirmed links':'Dotted lines mark unconfirmed links','legend'));
 const canvas=$('.canvas');
 if(reset){
  fit();
  if(innerWidth<600&&innerHeight>580&&fan&&n>=4){
   zoom=Math.min(innerWidth/930,(innerHeight-290)/(top-layout.minY));
   x=innerWidth*.5;y=119-layout.minY*zoom;transform();
   stage.insertAdjacentHTML('beforeend','<div class="touchhelp" style="top:'+Math.round(y+zoom*158-14)+'px;bottom:auto">Tap + for relatives · Pinch to zoom</div>')
  }
 }else transform();
 function activate(t){
  const to=t?.closest('[data-jump]')?.dataset.jump,i=t?.closest('[data-id]')?.dataset.id;
  if(to){
   closePanel();
   if(to.startsWith('person-')){
    const el=$('[data-id="'+to.slice(7)+'"]');focusTree(el);el.classList.add('chosen')
   }else focusTree($('#'+to))
  }
  else if(i)openPanel('person:'+i);else closePanel()
 }
 gestures(canvas,(a,b)=>{$('.touchhelp')?.remove();x+=a;y+=b;transform()},magnify,activate);
 canvas.addEventListener('pointermove',e=>{
  const item=e.target.closest('[data-id],[data-jump]'),tip=$('#tip');
  if(e.buttons||!item||e.pointerType!=='mouse'){tip.hidden=true;return}
  tip.textContent=item.getAttribute('aria-label');tip.hidden=false;
  tip.style.left=Math.max(5,Math.min(innerWidth-tip.offsetWidth-8,e.clientX-tip.offsetWidth/2))+'px';tip.style.top=Math.max(5,e.clientY-52)+'px'
 });
 canvas.onpointerleave=()=>$('#tip').hidden=true;
 canvas.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();activate(e.target)}};
}
function related(id){return Object.keys(P).filter(i=>P[i].places?.includes(id))}
function openPanel(key,tab='Story',push=true){
 if(push&&selected&&key!==selected)historyStack.push(selected);selected=key;const [type,i]=key.split(':');$('#tip').hidden=true;
 panel.hidden=false;panel.scrollTop=0;
 const top='<div class="closer">'+(historyStack.length?btn('back',icon('back')+' Back'):'<small>'+(type==='person'?'Family register':'Places')+'</small>')+round('close','x','Close')+'</div>';
 document.querySelector('.chosen')?.classList.remove('chosen');
 if(type==='place'){const ids=related(i);panel.innerHTML=top+'<div class="pad"><h1 style="margin:18px 0">'+esc(L[i][0])+'</h1><p class="bodycopy">'+esc(L[i][3])+'</p>'+btn('share','Share place','glass')+section('People',ids.length)+ids.map(j=>row(j)).join('')+section('Related records')+R.filter(r=>r.place===i||r.also?.includes(i)).map(recordRow).join('')+'</div>';return}
 const p=P[i],rs=R.filter(r=>r.ids.includes(i)),es=E.filter(e=>e.ids.includes(i)),ps=p.places||[];
 const family=new Map();
 if(+i)for(const [j,rel] of [[i*2,'Father'],[i*2+1,'Mother'],[Math.floor(i/2),'Child']]){
  if(!P[j])continue;
  const proposed=rel==='Child'?p.uncertain:P[j].uncertain;
  family.set(String(j),proposed?'Proposed '+rel.toLowerCase():rel);
 }
 for(const [j,rel] of Object.entries(p.kin||{}))family.set(j,rel);
 const kin=Array.from(family,([j,rel])=>row(j,rel));
 document.querySelector('[data-id="'+i+'"]')?.classList.add('chosen');
 const story='<div class="bodycopy">'+esc(p.bio).replaceAll('\n','<br>')+'</div>'+(p.proof?'<div class="note">'+esc(p.proof)+'</div>':'');
 const records=rs.length?section('Artifacts',rs.length)+rs.map(recordRow).join(''):'<p class="note">From family recollection. No separate document is attached.</p>';
 const events=es.length?section('Life events')+es.map(e=>btn(e.ref?'record:'+R.findIndex(r=>r.id===e.ref):'tab:Story','<span><small>'+esc(e.year)+'</small><b>'+esc(e.title)+'</b>'+esc(e.text)+'</span>','row story')).join(''):'';
 const places=ps.map(j=>btn('place:'+j,esc(L[j][0])+icon('next'),'row')).join('');
 panel.innerHTML=top+'<div class="pad"><div class="profile">'+portrait(i)+'<div><h1>'+esc(p.name)+'</h1><small>'+esc([relation(i),p.dates].filter(Boolean).join(' · '))+'</small></div></div><div class="actions">'+btn('show:'+i,icon('fan')+' Show in tree')+btn('share','Share profile')+'</div><div class="tabs">'+['Story','Family','Artifacts','Places'].map(t=>btn('tab:'+t,t,t===tab?'active':'')).join('')+'</div>'+
 ({Story:(i==='5'?'<div class="actions">'+btn('memoir','Read Rosalind’s journal')+'</div>':'')+story+events+records,Family:kin.join('')||'<p>No connected relatives.</p>',Artifacts:records,Places:places||'<p class="note">No confirmed place recorded.</p>'}[tab])+'</div>';
}
function dialog(content,cl=''){modal.className=cl;modal.innerHTML=content;if(!modal.open)modal.showModal();modal.scrollTop=0}
function viewRecord(j){
 rec=(j+R.length)%R.length;const r=R[rec];
 dialog('<div class="light"><div class="vtools"><small>'+(rec+1)+' / '+R.length+'</small><div>'+round('info','info','Toggle details')+round('dismiss','x','Close')+'</div></div><div class="canvas">'+art(r)+'</div><div class="varrows">'+round('prev','prev','Previous artifact')+'<div>'+round('less','minus','Zoom out')+round('size','fit','Fit artifact')+round('more','plus','Zoom in')+'</div>'+round('next','next','Next artifact')+'</div></div><article><small>'+esc(r.year+' · '+r.type)+'</small><h2>'+esc(r.title)+'</h2><p>'+esc(r.text)+'</p>'+(r.quote?'<small>'+esc(r.label||'Excerpt')+'</small><blockquote dir="auto">'+esc(r.quote)+'</blockquote>':'')+'<p><small>'+esc(r.source)+'<br>'+esc(r.note||'')+'</small></p>'+(r.memoir?btn('memoir','Read journal selections','row'):r.url?'<a href="'+esc(r.url)+'" target="_blank" rel="noreferrer">Open source</a>':'')+r.ids.map(i=>row(i)).join('')+'</article>','viewer');
 const el=$('.viewer .canvas'),obj=el.firstElementChild;let z=1,dx=0,dy=0;
 const apply=()=>obj.style.transform='translate('+dx+'px,'+dy+'px) scale('+z+')';
 const scale=(f,a,b)=>{const rect=el.getBoundingClientRect(),k=Math.max(.5,Math.min(z*f,18))/z;dx+=((a??rect.left+rect.width/2)-rect.left-rect.width/2-dx)*(1-k);dy+=((b??rect.top+rect.height/2)-rect.top-rect.height/2-dy)*(1-k);z*=k;apply()};
 gestures(el,(a,b)=>{dx+=a;dy+=b;apply()},scale);
 modal.querySelector('[data-action=more]').onclick=()=>scale(1.4);modal.querySelector('[data-action=less]').onclick=()=>scale(1/1.4);modal.querySelector('[data-action=size]').onclick=()=>{z=1;dx=dy=0;apply()};
 el.ondblclick=e=>scale(z>1?1/z:2,e.clientX,e.clientY);
}
function readJournal(){
 const sections=['journal','shop','levitt','ann','movies','wedding','letter'].map(id=>{let r=R.find(k=>k.id===id);return '<section><h2>'+esc(r.title)+'</h2><small>'+esc(r.source)+'</small><p>'+esc(r.text)+'</p><blockquote>'+esc(r.quote)+'</blockquote>'+btn('record:'+R.indexOf(r),'View family connections')+'</section>'}).join('');
 dialog('<div class="closer"><small>From the family papers</small>'+round('dismiss','x','Close')+'</div><article class="essay"><div class="byline">Rosalind Miriam Rabino Engels</div><h1>In her own words</h1><p>Selections from <em>Family History</em> (2007) and <em>My Journal</em> (2008), written for Eric and Emil. The smaller text introduces each selection. The larger text preserves Rosalind’s words, with gaps between excerpts. Paragraph references omit the headings.</p>'+sections+'</article>','reading')
}
function search(){
 dialog('<div class="pad"><div class="query">'+icon('search')+'<input type="search" id="q" placeholder="People, places and artifacts" aria-label="Search archive">'+round('dismiss','x','Close')+'</div><div id="results"></div></div>');
 const q=$('#q');q.oninput=()=>{const v=q.value.trim().toLowerCase(),match=s=>s.toLowerCase().includes(v);
 const found=Object.keys(P).filter(i=>match(P[i].name+' '+(P[i].short||'')+' '+(P[i].dates||'')+' '+(P[i].alias||''))).map(i=>row(i)).join('')+Object.keys(L).filter(i=>match(L[i][0])).map(i=>btn('place:'+i,esc(L[i][0]),'row')).join('')+R.filter(r=>match([r.title,r.year,r.text,r.quote,r.source].join(' '))).map(recordRow).join('');
 $('#results').innerHTML=found||'<p class="note">No matches. Try a surname or a year.</p>';$('#results').scrollTop=0};
 q.oninput();q.focus();q.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();e.stopPropagation();$('#results button')?.click()}};
}
function menu(target,contents){
 popup.innerHTML=contents;popup.hidden=false;const b=target.getBoundingClientRect();popup.style.left=Math.max(8,Math.min(innerWidth-popup.offsetWidth-8,b.left))+'px';popup.style.top=(b.top<innerHeight/2?b.bottom+9:b.top-popup.offsetHeight-9)+'px';
}
document.addEventListener('pointerdown',e=>{if(!popup.contains(e.target))popup.hidden=true});
document.addEventListener('click',e=>{
 const t=e.target.closest('[data-action]');if(!t){if(e.target===modal&&modal.className!=='viewer'){const b=modal.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)modal.close()}return}
 const [a,v]=t.dataset.action.split(':');popup.hidden=true;
 if(['person','place','record'].includes(a)){if(a==='record')viewRecord(+v);else{modal.close();openPanel(a+':'+v)}return}
 switch(a){
 case 'view':view=v;render();break;
 case 'reset':mode='Fan chart';view='Tree';depth=99;supportedOnly=false;render();break;
 case 'memoir':readJournal();break;
 case 'home':menu(t,'<small>Engels &amp; Stahler<br>'+Object.keys(P).length+' people · '+R.length+' artifacts</small>'+btn('memoir','Rosalind’s journal')+btn('reset',icon('fan')+' Reset tree')+btn('about',icon('info')+' About the records')+btn('download',icon('save')+' Download the PDF'));break;
 case 'about':dialog('<div class="closer"><h3>About this family tree</h3>'+round('dismiss','x','Close')+'</div><div class="pad bodycopy"><p>Compiled for the Engels and Stahler families in December 2026. Danny confirmed his parents and grandparents. Dotted outlines mark unconfirmed links. Open a name to see the evidence. Relatives beyond a proposed link depend on that link too.</p><p>The fan shows direct ancestors. Choose a numbered circle to see siblings, spouses and other relatives below the fan. Each label gives the relationship to the person above it along the connecting line. Choose the branch heading to return. Drag to move, scroll or pinch to zoom, and choose a name for the family record.</p><p>Photographs and scans retain their source credits. Typeset excerpts and research notes are reading copies. Source links open external sites.</p><small>Map data © Natural Earth and U.S. Census Bureau. Newsreader is distributed under the SIL Open Font License.</small></div>');break;
 case 'mode':if(view==='Timeline')tmode=v;else gmode=v;render();break;
 case 'filter':menu(t,['All branches','Engels','Stahler'].map(k=>btn('branch:'+k,k,k===filter?'active':'')).join(''));break;
 case 'branch':filter=v;render();break;
 case 'chart':menu(t,['Fan chart','Pedigree'].map(k=>btn('style:'+k,k,k===mode?'active':'')).join(''));break;
 case 'style':mode=v;render();break;
 case 'support':supportedOnly=!supportedOnly;depth=99;render();break;
 case 'gens':menu(t,'<small>'+levels(true)+' supported generations<br>Counting Danny as generation one</small>'+btn('support',supportedOnly?'Include proposed links':'Hide proposed links')+Array.from({length:maxDepth()-1},(_,k)=>btn('depth:'+(k+2),(k+2)+' generations',k+2===Math.min(depth,maxDepth())?'active':'')).join(''));break;
 case 'depth':depth=+v;render();fit();break;
 case 'fit':fit();break;case 'in':magnify(1.25);break;case 'out':magnify(.8);break;
 case 'close':closePanel();break;case 'back':openPanel(historyStack.pop(),'Story',false);break;
 case 'tab':openPanel(selected,v,false);break;
 case 'show':{
  view='Tree';if(!supported(v))supportedOnly=false;depth=99;render();
  const el=$('[data-id="'+v+'"]');
  focusTree(el);el.classList.add('chosen');break
 }
 case 'search':search();break;case 'dismiss':modal.close();break;case 'share':shareFamily();break;
 case 'info':modal.classList.toggle('full');break;case 'prev':viewRecord(rec-1);break;case 'next':viewRecord(rec+1);break;case 'download':window.open('Engels-Stahler-Family.pdf?v=52ad8a5ca7a0');break;case 'print':window.print();break;
 }
});
window.addEventListener('keydown',e=>{if(modal.open){if(modal.classList.contains('viewer')&&['ArrowRight','ArrowLeft'].includes(e.key))viewRecord(rec+(e.key==='ArrowRight'?1:-1));return}
 if(e.key==='Escape'){if(!popup.hidden)popup.hidden=true;else closePanel()}
 if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();search()}
 if(view==='Tree'&&!e.metaKey&&!e.ctrlKey){if(e.key==='+'||e.key==='=')magnify(1.25);if(e.key==='-')magnify(.8);if(e.key==='0')fit()}
});
window.addEventListener('resize',()=>{popup.hidden=true;if(view==='Tree')fit()});
const edition=document.querySelector('meta[name="engels-build"]').content;
function familyURL(build){
 const url=new URL(location.href);
 url.search='?v='+build;
 url.hash=selected || (view==='Tree'?'':'view:'+view);
 return url;
}
async function shareFamily(){
 const url=familyURL(edition);
 const title=selected.startsWith('person:')?P[selected.slice(7)].name+' · Family history':document.title;
 try{
  if(navigator.share && matchMedia('(pointer:coarse)').matches){await navigator.share({title,url:url.href});return}
  await navigator.clipboard.writeText(url.href);toast('Link copied');
 }catch(e){
  if(e.name==='AbortError')return;
  dialog('<div class="closer"><h3>Share this view</h3>'+round('dismiss','x','Close')+'</div><div class="pad"><input id="sharedLink" readonly aria-label="Link to this view" style="width:100%" value="'+esc(url.href)+'"></div>');
  $('#sharedLink').select();
 }
}
function openSharedView(){
 const [type,id]=location.hash.slice(1).split(':');
 modal.close();
 view=type==='view'&&['Tree','Artifacts','Timeline','Places','Summary'].includes(id)?id:type==='place'?'Places':'Tree';
 render();
 if(type==='person'&&Object.hasOwn(P,id)||type==='place'&&Object.hasOwn(L,id))openPanel(type+':'+id);
}
window.addEventListener('hashchange',openSharedView);
openSharedView();

// GitHub Pages allows ten minutes of HTML caching. A restored tab can be much older.
async function checkEdition(){
 if(location.protocol!=='https:'||document.hidden||document.querySelector('#refresh-edition'))return;
 try{
  const response=await fetch('version.json?check='+Date.now(),{cache:'no-store'});
  if(!response.ok)return;
  const {build}=await response.json();
  if(build===edition||!/^[a-f0-9]{12}$/.test(build)||document.querySelector('#refresh-edition'))return;
  const update=document.createElement('button');
  update.id='refresh-edition';
  update.textContent='Open the latest family edition →';
  update.onclick=()=>location.assign(familyURL(build));
  document.body.append(update);
 }catch{} // Keep the current archive usable offline.
}
window.addEventListener('pageshow',checkEdition);
document.addEventListener('visibilitychange',checkEdition);
