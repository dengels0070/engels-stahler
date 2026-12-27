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
const cast=ids=>'<span class="cast"><span class="faces">'+ids.slice(0,3).map(portrait).join('')+'</span><small>'+esc(ids.slice(0,3).map(i=>P[i].short||P[i].name).join(', '))+(ids.length>3?' <i>…and '+(ids.length-3)+(ids.length>4?' others':' other')+'</i>':'')+'</small></span>';
const row=(i,rel='')=>btn('person:'+i,portrait(i)+'<span><b>'+esc(P[i].name)+'</b><small>'+esc([rel||relation(i),P[i].dates].filter(Boolean).join(' · '))+'</small></span>'+icon('next'),'row');
const relation=i=>{if(P[i].relation)return P[i].relation;if(!+i)return 'Relative';const level=Math.floor(Math.log2(i));return 'Great-'+'great-'.repeat(Math.max(0,level-3))+'grand'+(i%2?'mother':'father')};
const section=(s,n='')=>'<h3 class="section">'+s+'<small>'+n+'</small></h3>';
const art=(r,full=false)=>r.img?'<img loading="'+(full?'eager':'lazy')+'" alt="'+esc(r.imageCaption||r.title)+'" draggable="false" src="'+(full?r.img:r.thumb)+'">':'<span class="paper"><small>'+esc(r.type)+' · '+esc(r.year)+'</small><b>'+esc(r.title)+'</b>'+esc((r.quote||r.text).slice(0,125))+((r.quote||r.text).length>125?'…':'')+'</span>';
const mediaKind=r=>r.img?(r.imageKind||'Photo or scan'):'Text only';
const recordMeta=(r,detail)=>esc([r.year,mediaKind(r)==='Photo or scan'||!r.img?'':r.imageKind,detail].filter(Boolean).join(' · '));
const recordRow=r=>btn('record:'+R.indexOf(r),(r.img?'<img loading="lazy" class="record" alt="" src="'+r.thumb+'">':icon('info'))+'<span><b>'+esc(r.title)+'</b><small>'+recordMeta(r,r.source)+'</small></span>'+icon('next'),'row');
let view='Tree',mode='Fan chart',gmode='Gallery',tmode='Highlights',depth=99,zoom=1,x=0,y=0,dispose=null,selected='',historyStack=[],rec=0,toastTime,layout,filter='All branches';
let gzoom=1;
function setGallery(z){gzoom=Math.max(.6,Math.min(2.4,z));$('.gallery').style.setProperty('--z',gzoom);$('#gpct').textContent=Math.round(gzoom*100)+'%'}
let supportedOnly=false, mediaFilter='All artifacts', recordOrder=R, menuTrigger;
const isPhoto=r=>!!r.img&&/photo|portrait/i.test(r.type)&&!/grave|memorial/i.test(r.type);
const mediaKeys={'All artifacts':'all','Photographs':'photographs','With images':'images','Photos & scans':'scans','Excerpts':'excerpts','Related':'related','Text only':'text'};
const mediaOptions=Object.keys(mediaKeys).filter(option=>R.some(r=>matchesMedia(r,option)));
function matchesMedia(r,option){
 if(option==='All artifacts')return true;
 if(option==='With images')return !!r.img;
 if(option==='Photographs')return isPhoto(r);
 return mediaKind(r)===({'Photos & scans':'Photo or scan',Excerpts:'Source excerpt',Related:'Related record'}[option]||option);
}
const imageCount=items=>items.filter(r=>r.img).length;
const recordCount=items=>items.length+' total · '+imageCount(items)+' with images';
const eventVisible=(e,b)=>visible(e,b)&&(tmode!=='Highlights'||e.story);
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
function isMember(id,branch){
 if(branch==='All branches'||id==='1')return true;
 while(P[id].anchor)id=P[id].anchor;
 return (slot(id).toString(2)[1]==='0'?'Engels':'Stahler')===branch;
}
const visible=(r,b=filter)=>r.ids.some(i=>isMember(i,b));
function toast(t){clearTimeout(toastTime);$('#toast').textContent=t;$('#toast').hidden=false;toastTime=setTimeout(()=>$('#toast').hidden=true,4200)}
function closePanel(){panel.hidden=true;selected='';historyStack=[];document.querySelector('.chosen')?.classList.remove('chosen')}
function render(reset=true){
 dispose?.();dispose=null;closePanel();hideMenu();stage.innerHTML='';stage.dataset.view=view;stage.scrollTop=0;controls.innerHTML='';modes.innerHTML='';
 $('nav').innerHTML=['Tree','Artifacts','Timeline','Places','Summary'].map(v=>btn('view:'+v,v,v===view?'active':'')).join('');
 const toggle=(keys,m)=>modes.innerHTML=keys.map(k=>btn('mode:'+k,({Highlights:'Stories',Everything:'All events'})[k]||k,k===m?'active':'')).join('');
 if(view==='Tree'){tree(reset);return}
 if(view==='Summary'){summary();return}
 if(view==='Places'){stage.innerHTML='<div id="atlas" style="position:absolute;inset:0"></div>';dispose=window.mountMap($('#atlas'),Object.entries(L).map(([id,[name,lat,lon]])=>({id,name,lat,lon,count:related(id).length})).filter(p=>p.count),id=>openPanel('place:'+id));return}
 controls.innerHTML=btn('filter',filter+icon('down'),'glass');
 if(view==='Artifacts'){
  toggle(['Gallery','Index'],gmode);
  if(gmode==='Gallery')controls.innerHTML+='<div class="glass gzoom">'+round('gout','minus','Smaller images')+'<button id="gpct" data-action="greset" title="Reset image size">'+Math.round(gzoom*100)+'%</button>'+round('gin','plus','Larger images')+'</div>';
  const items=R.filter(r=>visible(r)&&matchesMedia(r,mediaFilter));
  controls.insertAdjacentHTML('afterbegin',btn('media',esc(mediaFilter)+' · '+items.length+icon('down'),'glass'));
  stage.innerHTML=gmode==='Gallery'?'<div class="collection gallery" style="--z:'+gzoom+'">'+items.map(r=>btn('record:'+R.indexOf(r),'<span class="art">'+art(r)+'</span><span>'+esc(r.title)+'<small>'+recordMeta(r,r.type)+'</small></span>','artifact')).join('')+'</div>':'<div class="collection index">'+items.map(recordRow).join('')+'</div>';
 }else{
  toggle(['Highlights','Everything'],tmode);
  stage.innerHTML='<div class="timeline">'+eraList(E.filter(e=>eventVisible(e,filter)),e=>btn(e.ref?'record:'+R.findIndex(r=>r.id===e.ref):'person:'+e.ids[0],'<span class="year">'+esc(e.year)+'</span><span class="art">'+(e.ref?art(R.find(r=>r.id===e.ref)):'')+'</span><span><h2>'+esc(e.title)+'</h2><p>'+esc(e.text)+'</p>'+cast(e.ids)+'</span>','moment'))+'</div>';
 }
}
function summary(){
 stage.innerHTML='<article class="essay">'+db.essay+'</article>';
 controls.innerHTML=btn('contents',icon('layers')+' Chapters'+icon('down'),'glass')+
  btn(typeof shareFamily==='function'?'download':'print',icon('save')+(typeof shareFamily==='function'?' Download':' Print / PDF'),'glass');
 const chapters=[...stage.querySelectorAll('.chapter')];
 const rail=document.createElement('div');
 rail.className='chapters';rail.setAttribute('aria-label','Chapters');
 rail.innerHTML=chapters.map((c,i)=>btn('chapter:'+i,'','',c.querySelector('h2').textContent)).join('');
 stage.append(rail);
 const sync=()=>{
  const current=chapters.findLastIndex(c=>c.getBoundingClientRect().top<innerHeight*.4);
  [...rail.children].forEach((b,i)=>b.classList.toggle('active',i===Math.max(0,current)));
 };
 stage.addEventListener('scroll',sync);sync();
 dispose=()=>stage.removeEventListener('scroll',sync);
}
function gestures(el,move,scale,click){
 const points=new Map();let last,drag=false;
 function position(){const [a,b]=points.values();return b?[(a[0]+b[0])/2,(a[1]+b[1])/2,Math.hypot(a[0]-b[0],a[1]-b[1])]:[...a,0]}
 el.onpointerdown=e=>{if(e.button!==0)return;drag=points.size>0;points.set(e.pointerId,[e.clientX,e.clientY]);last=position();el.setPointerCapture(e.pointerId);$('#tip').hidden=true};
 el.onpointermove=e=>{if(!points.has(e.pointerId))return;points.set(e.pointerId,[e.clientX,e.clientY]);const p=position(),dx=p[0]-last[0],dy=p[1]-last[1];if(!drag&&Math.hypot(dx,dy)<4&&!p[2])return;drag=true;move(dx,dy);if(p[2]&&last[2])scale(p[2]/last[2],p[0],p[1]);last=p};
 function release(e){
  if(!points.delete(e.pointerId))return;
  if(e.type!=='pointerup')drag=true;
  if(points.size)last=position()
 }
 el.onpointerup=el.onpointercancel=el.onlostpointercapture=release;
 // Opening the panel at pointerup can send the subsequent touch click into a record.
 if(click)el.onclick=e=>{if(!drag&&!points.size)click(document.elementFromPoint(e.clientX,e.clientY))};
 el.onwheel=e=>{e.preventDefault();scale(Math.exp(-Math.sign(e.deltaY)*Math.min(.28,Math.abs(e.deltaY)*.003)),e.clientX,e.clientY)};
}
function transform(){const g=$('#root');if(!g)return;g.setAttribute('transform','translate('+x+' '+y+') scale('+zoom+')');g.classList.toggle('overview',mode==='Fan chart'&&zoom<.59);g.classList.toggle('mini',mode==='Fan chart'&&zoom<.28);$('#pct').textContent=Math.round(zoom*100)+'%'}
function treeViewport(){
 const {minX,maxX,minY,maxY}=layout,top=innerWidth<841?78:88,bottom=innerWidth<841?150:93;
 const w=innerWidth-(innerWidth<600?16:56),h=Math.max(150,innerHeight-top-bottom);
 return {cx:innerWidth/2,cy:top+h/2,fit:Math.min(w/(maxX-minX),h/(maxY-minY),1.75)}
}
function magnify(f,a=layout.viewport.cx,b=layout.viewport.cy){
 $('.touchhelp')?.remove();$('#tip').hidden=true;
 const min=matchMedia('(pointer:coarse)').matches?layout.viewport.fit:.06;
 const z=Math.max(min,Math.min(7,zoom*f));
 if(z===layout.viewport.fit&&f<1){fit();return}
 x=a-(a-x)*z/zoom;y=b-(b-y)*z/zoom;zoom=z;transform()
}
function fit(){
 $('.touchhelp')?.remove();
 const {minX,maxX,minY,maxY,viewport}=layout;
 zoom=viewport.fit;
 x=viewport.cx-(maxX+minX)*zoom/2;y=viewport.cy-(maxY+minY)*zoom/2;transform()
}
function resizeTree(){
 const prev=layout.viewport,next=layout.viewport=treeViewport();
 // Mobile browser bars change the viewport height during navigation.
 if(zoom<=prev.fit||zoom<=next.fit){fit();return}
 if(prev.cx!==next.cx){x+=next.cx-prev.cx;y+=next.cy-prev.cy;transform()}
}
function focusTree(el){
 const b=el.getBoundingClientRect(),w=b.width/zoom,h=b.height/zoom;
 const a=(b.left+b.width/2-x)/zoom,c=(b.top+b.height/2-y)/zoom;
 zoom=Math.min((innerWidth-32)/w,Math.max(160,innerHeight-255)/h,1.65);
 x=innerWidth/2-a*zoom;y=(innerHeight/2-(innerWidth<841?18:0))-c*zoom;transform();
 $('.touchhelp')?.remove();$('#tip').hidden=true
}
const palette={2:'#d1c4ae',3:'#b2c8d4',4:'#d7cbb7',5:'#c7dfbb',6:'#bdcfdb',7:'#ddc4c0'};
function familyTree(n){
 const bySlot=new Map(Object.keys(P).filter(k=>slot(k)&&slot(k)<2**n).map(k=>[slot(k),k]));
 function branch(i,level,color){
  const id=bySlot.get(i);
  if(!id||supportedOnly&&P[id].uncertain)return;
  const tint=palette[i]||color;
  const next=[branch(i*2,level+1,tint),branch(i*2+1,level+1,tint)].filter(Boolean);
  return {id,level,color:tint,next,subtitle:(!supportedOnly&&P[id].chartNote)||P[id].dates}
 }
 return branch(1,0,'#fffef8')
}
const label=(s,size,dy,c='')=>'<text y="'+dy+'" font-size="'+size+'" text-anchor="middle" class="'+c+'">'+esc(s)+'</text>';
// A documented parent can have a tentative earlier identity, such as Rose in Jonava.
const chartName=p=>(supportedOnly&&p.supportedName)||p.short||p.name;
function personShape(id,body){
 const p=P[id],tentative=p.uncertain||(!supportedOnly&&p.supportedName);
 return '<g class="sector'+(tentative?' uncertain':'')+'" role="button" tabindex="0" data-id="'+id+'" aria-label="'+esc(((supportedOnly&&p.supportedName)||p.name)+(!supportedOnly&&p.chartNote?' · '+p.chartNote:'')+(tentative?' · Unconfirmed link':''))+'">'+body+'</g>'
}
function fanChart(root,n){
 const rad=d=>d*Math.PI/180,pt=(a,r)=>[Math.sin(rad(a))*r,-Math.cos(rad(a))*r];
 const arc=(a,b,r,R)=>'M'+pt(a,r)+'A'+[r,r,0,0,1,...pt(b,r)]+'L'+pt(b,R)+'A'+[R,R,0,0,0,...pt(a,R)]+'Z';
 const radius=l=>100+170*l;
 const me=P[root.id],name=me.short||me.name;
 const centerPerson=personShape(root.id,'<circle r="99" fill="#fffef8"/><clipPath id="photo"><rect x="-35" y="-62" width="70" height="70" rx="12"/></clipPath><image x="-35" y="-62" width="70" height="70" preserveAspectRatio="xMidYMid slice" clip-path="url(#photo)" href="'+me.img+'"/>'+label(name,Math.min(24,334/name.length),38)+label(me.dates,14,58,'sub'));

 // Siblings share an inset inside their relative’s wedge and never take an ancestor slot.
 function familyInset(ids,cx,cy,angle,compact,group){
  const columns=group?ids.length:Math.max(compact?4:3,Math.ceil(ids.length/2));
  const step=156/columns;
  const width=step-4,height=compact?17:24;
  return '<g transform="translate('+cx+' '+cy+') rotate('+angle+')">'+
   ids.map((id,j)=>{
    const p=P[id],row=Math.floor(j/columns),count=Math.min(columns,ids.length-row*columns);
    const x=(j%columns-(count-1)/2)*step;
    const y=group?14:compact?11+row*21:ids.length>3?21+row*29:38;
    const first=p.short.split(' ')[0].split('-')[0];
    return '<g class="fan-sibling'+(p.uncertain?' uncertain':'')+'" transform="translate('+x+' '+y+')" role="button" tabindex="0" data-id="'+id+'" aria-label="'+esc(p.name+' · '+p.relation)+'">'+
     '<rect x="'+(-width/2)+'" y="'+(-height/2)+'" width="'+width+'" height="'+height+'" rx="5"/>'+label(first,Math.min(compact?11:13,(width-3)/(first.length*.54)),compact?3.5:4)+'</g>'
   }).join('')+'</g>'
 }
 function wedge(entry){
  const {id,level,color,subtitle}=entry,p=P[id],name=chartName(p);

  // Fixed pedigree slots keep a missing parent from shifting the other branches.
  const step=210/2**level,a=-105+(slot(id)-2**level)*step,b=a+step;
  const mid=(a+b)/2,r=radius(level-1),R=radius(level),center=(r+R)/2;
  const [cx,cy]=pt(mid,center);
  const showFace=p.img&&!(supportedOnly&&p.supportedName);
  const group=!!p.fanFamily;
  const siblings=(p.fanFamily||p.fanSiblings||[]).filter(s=>!supportedOnly||supported(s));
  const compact=level>=5&&siblings.length>0;
  const twoRows=siblings.length>3;
  const stacked=showFace&&level===4&&!twoRows;
  const tangent=stacked||level<=3&&rad(b-a)*center>180;
  const angle=tangent?mid:mid+(mid<0?90:-90);
  const face=showFace?(compact?28:tangent?62:twoRows?32:40):0;
  const width=tangent?center*rad(b-a)*.82:150-(face?face+5:0);
  const height=tangent?130:2*(r+14)*Math.sin(rad(b-a)/2);
  const size=Math.min(compact?15:40,[0,37,31,25,21,19,18,17][level]||16,width/((stacked?Math.max(...name.split(" ").map(w=>w.length)):name.length)*.53),height/(subtitle?2.15:1.22));
  const small=subtitle?Math.min(15,size*.75,width/(subtitle.length*.55)):0;
  const opacity=1-(level-1)*.063;
  const split=name.lastIndexOf(' ');
  const lines=group?label(name,Math.min(16,264/name.length),-9):stacked?label(name.slice(0,split),size,-13)+label(name.slice(split+1),size,8):label(name,size,subtitle?0:size*.32);
  const caption=group?label(p.fanFamilyLabel,10,2,"sub"):subtitle?label(subtitle,small,stacked?24:small*1.16,subtitle===p.chartNote?'sub tentative':'sub'):'';
  const portrait=face?'<clipPath id="face-'+id+'"><circle r="'+face/2+'"/></clipPath><g transform="translate('+(tangent?0:-76+face/2)+' '+(compact?-26:tangent?-37:twoRows?-37:0)+') rotate('+(-angle)+')"><image x="'+(-face/2)+'" y="'+(-face/2)+'" height="'+face+'" width="'+face+'" preserveAspectRatio="xMidYMid slice" clip-path="url(#face-'+id+')" href="'+p.img+'"/><circle r="'+face/2+'" fill="none" stroke="#fffaf3" stroke-width="2"/></g>':'';
  const inset=siblings.length?familyInset(siblings,cx,cy,angle,compact,group):'';
  const move=group?'0 0':compact?((face?face+5:0)/2)+' -27':twoRows?((face?face+5:0)/2)+' -36':inset?'0 -26':face?(tangent?'0 31':(face+5)/2+' 0'):'0 0';
  return personShape(id,'<path d="'+arc(a,b,r,R)+'" fill="'+color+'" fill-opacity="'+opacity+'"/>'+
   '<g transform="translate('+cx+' '+cy+') rotate('+angle+')">'+portrait+'<g transform="translate('+move+')">'+lines+caption+'</g>'+(inset&&!group?label(p.insetLabel||(siblings.length>1?'Siblings':'Sibling'),compact?10:12,compact?-4:twoRows?1:15,'sub'):'')+'</g>')+inset;
 }
 function draw(entry){
  return wedge(entry)+entry.next.map(draw).join('')
 }
 return centerPerson+root.next.map(draw).join('')
}
function pedigreeChart(root){
 let row=0,lines='',shapes='';
 function draw({id,next,level,color,subtitle}){
  const p=P[id],name=chartName(p),x=level*254;
  const ys=next.map(draw),y=ys.length?(ys[0]+ys.at(-1))/2:row++*94;
  next.forEach((parent,j)=>{
   lines+='<path class="branch-link'+(P[parent.id].uncertain||(!supportedOnly&&P[parent.id].supportedName)?' proposed':'')+'" d="M'+[x+110,y]+'h17V'+ys[j]+'h17"/>'
  });
  shapes+=personShape(id,'<g transform="translate('+x+' '+y+')"><rect x="-110" y="-32" width="220" height="64" rx="12" fill="'+color+'" fill-opacity=".9"/>'+label(name,Math.min(21,355/name.length),subtitle?0:6)+(subtitle?label(subtitle,12,18,subtitle===p.chartNote?'sub tentative':'sub'):'')+'</g></g>');
  return y
 }
 draw(root);
 return lines+shapes
}
function tree(reset){
 const n=Math.min(depth,maxDepth()),fan=mode==='Fan chart';
 controls.innerHTML=btn('gens',icon('layers')+n+'<span class="compact">generations</span>'+icon('down'),'glass','Generations')+btn('chart',icon('fan')+'<span class="compact">'+mode+'</span>'+icon('down'),'glass','Chart style')+'<div class="glass">'+round('out','minus','Zoom out')+'<button id="pct" data-action="fit" title="Fit tree"></button>'+round('in','plus','Zoom in')+'</div>'+btn('fit',icon('fit'),'glass round','Fit tree');
 const root=familyTree(n);
 stage.innerHTML='<div class="canvas"><svg width="100%" height="100%"><g id="root">'+(fan?fanChart(root,n):pedigreeChart(root))+'</g></svg></div>';
 const box=$('#root').getBBox();
 layout={minX:box.x,maxX:box.x+box.width,minY:box.y,maxY:box.y+box.height};
 layout.viewport=treeViewport();
 if(supportedOnly)stage.insertAdjacentHTML('beforeend',btn('support','Show unconfirmed links','legend'));
 const canvas=$('.canvas');
 if(reset){
  fit();
  if(innerWidth<600&&innerHeight>580&&fan){
   stage.insertAdjacentHTML('beforeend','<div class="touchhelp">Pinch to zoom · Drag to explore</div>')
  }
 }else transform();
 function activate(t){
  const i=t?.closest('[data-id]')?.dataset.id;
  if(i)openPanel('person:'+i);else closePanel()
 }
 gestures(canvas,(a,b)=>{$('.touchhelp')?.remove();x+=a;y+=b;transform()},magnify,activate);
 canvas.addEventListener('pointermove',e=>{
  const item=e.target.closest('[data-id]'),tip=$('#tip');
  if(e.buttons||!item||e.pointerType!=='mouse'){tip.hidden=true;return}
  const person=P[item.dataset.id];
  tip.innerHTML='<b>'+esc(person.name)+'</b><span>'+esc([person.dates,person.birthplace,person.uncertain?'Unconfirmed link':''].filter(v=>v&&v!=='Unknown'&&v!=='Private').join(' · '))+'</span>';tip.hidden=false;
  tip.style.left=Math.max(5,Math.min(innerWidth-tip.offsetWidth-8,e.clientX-tip.offsetWidth/2))+'px';tip.style.top=Math.max(5,e.clientY-tip.offsetHeight-12)+'px'
 });
 canvas.onpointerleave=()=>$('#tip').hidden=true;
 canvas.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();activate(e.target)}};
}
function related(id){return Object.keys(P).filter(i=>P[i].places?.includes(id))}
function lifeFacts(p){
 const line=(k,v)=>'<div><dt>'+k+'</dt><dd>'+esc(v==='Private'?'Not shared':v||'Unknown')+'</dd></div>';
 if(p.birth==='Private'&&p.death==='Private')return '<p class="privacy">Birth details are private.</p>';
 return '<dl class="facts">'+line('Born',p.birth)+line('Birthplace',p.birthplace)+
  (p.death==='Living'||p.death==='Private'?'':line('Death date',p.death))+'</dl>';
}
function openPanel(key,tab='Story',push=true){
 if(push&&selected&&key!==selected)historyStack.push({key:selected,tab:panel.dataset.tab,scroll:panel.scrollTop});
 selected=key;panel.dataset.tab=tab;const [type,i]=key.split(':');$('#tip').hidden=true;
 panel.hidden=false;panel.scrollTop=0;
 const top='<div class="closer">'+(historyStack.length?btn('back',icon('back')+' Back'):'<small>'+(type==='person'?'':'Places')+'</small>')+round('close','x','Close')+'</div>';
 document.querySelector('.chosen')?.classList.remove('chosen');
 if(type==='place'){const ids=related(i),records=R.filter(r=>r.place===i||r.also?.includes(i)),pics=records.filter(r=>r.img).sort((a,b)=>isPhoto(b)-isPhoto(a));panel.innerHTML=top+'<div class="pad"><h1 style="margin:18px 0">'+esc(L[i][0])+'</h1><p class="meta">'+ids.length+(ids.length===1?' person':' people')+' · '+records.length+(records.length===1?' record':' records')+(pics.length?' · '+pics.length+(pics.length===1?' image':' images'):'')+'</p>'+(pics.length?'<div class="strip">'+pics.map(r=>btn('record:'+R.indexOf(r),art(r),'',r.title)).join('')+'</div>':'')+'<p class="bodycopy">'+esc(L[i][3])+'</p>'+btn('share','Share place','glass')+section('People',ids.length)+ids.map(j=>row(j)).join('')+section('Related records',recordCount(records))+records.map(recordRow).join('')+'</div>';return}
 const p=P[i],rs=R.filter(r=>r.ids.includes(i)),es=E.filter(e=>e.ids.includes(i)),ps=p.places||[];
 const family=new Map();
 if(+i)for(const [j,rel] of [[i*2,'Father'],[i*2+1,'Mother'],[Math.floor(i/2),'Child']]){
  if(!P[j])continue;
  const proposed=rel==='Child'?p.uncertain:P[j].uncertain;
  family.set(String(j),proposed?'Proposed '+rel.toLowerCase():rel);
 }
 for(const [j,rel] of Object.entries(p.kin||{}))family.set(j,rel);
 const siblings=[],others=[];
 for(const [j,rel] of family)(/\b(brother|sister|sibling)$/i.test(rel)?siblings:others).push([j,rel]);
 const rows=entries=>entries.map(([j,rel])=>row(j,rel)).join('');
 const kin=siblings.length?section('Siblings',siblings.length)+rows(siblings)+(others.length?section('Other family')+rows(others):''):rows(others);
 const preview=siblings.slice(0,2).map(([j,rel])=>esc((P[j].short||P[j].name).split(' ')[0])+(/^(brother|sister|sibling)$/i.test(rel)?'':'?'));
 if(siblings.length>2)preview.push('+'+(siblings.length-2));
 const siblingLink=siblings.length?btn('tab:Family','<b>'+(siblings.length===1?'Sibling':'Siblings')+'</b><span>'+preview.join(' · ')+'</span>'+icon('next'),'sibling-link'):'';
 let ancestor=i;
 while(P[ancestor].anchor)ancestor=P[ancestor].anchor;
 const chartId=document.querySelector('.fan-sibling[data-id="'+i+'"]')?i:ancestor;
 const showLabel=i===chartId?'Show in tree':'Show '+(P[ancestor].short||P[ancestor].name).split(' ')[0]+' in tree';
 const treeLink=btn('show:'+chartId,icon('fan')+' '+esc(showLabel));
 document.querySelector('[data-id="'+chartId+'"]')?.classList.add('chosen');
 const feature=p.featured&&rs.find(r=>r.id===p.featured);
 const images=rs.filter(r=>r.img).sort((a,b)=>Number(b===feature)-Number(a===feature));
 const strip=images.length?'<div class="rail-title">'+section('Artifacts')+btn('tab:Artifacts',images.length+(images.length===1?' image':' images')+icon('next'))+'</div><div class="strip">'+images.map(r=>btn('record:'+R.indexOf(r),art(r),'',r.title)).join('')+'</div>':'';
 const note='<details class="sources"><summary>How we know</summary>'+[p.dateNote,p.proof].filter(Boolean).map(v=>'<p>'+esc(v)+'</p>').join('')+'</details>';
 const story=lifeFacts(p)+'<div class="bodycopy">'+esc(p.bio).replaceAll('\n','<br>')+'</div>'+note;
 const records=rs.length?section('Artifacts',recordCount(rs))+rs.map(recordRow).join(''):'<p class="note">From family recollection. No separate document is attached.</p>';
 const events=es.length?section('Life events')+es.map(e=>btn(e.ref?'record:'+R.findIndex(r=>r.id===e.ref):'tab:Story','<span><small>'+esc(e.year)+'</small><b>'+esc(e.title)+'</b>'+esc(e.text)+'</span>','row story')).join(''):'';
 const places=ps.map(j=>btn('place:'+j,esc(L[j][0])+icon('next'),'row')).join('');
 panel.innerHTML=top+'<div class="pad"><div class="profile">'+portrait(i)+'<div><h1>'+esc(p.name)+'</h1><small>'+esc([i==='1'?'Starting person':relation(i),p.uncertain&&!/probable|possible|proposed/i.test(relation(i))?'Unconfirmed link':''].filter(Boolean).join(' · '))+'</small></div></div><div class="actions">'+treeLink+btn('share','Share profile')+'</div><div class="tabs">'+['Story','Family','Artifacts','Places'].map(t=>btn('tab:'+t,t,t===tab?'active':'')).join('')+'</div>'+
 ({Story:story+(i==='5'?'<div class="actions">'+btn('memoir','Read Rosalind’s family manuscripts')+'</div>':'')+siblingLink+strip+events+(images.length?'':records),Family:kin||'<p>No connected relatives.</p>',Artifacts:records,Places:places||'<p class="note">No confirmed place recorded.</p>'}[tab])+'</div>';
}
function dialog(content,cl=''){modal.className=cl;modal.innerHTML=content;if(!modal.open)modal.showModal();modal.scrollTop=0}
function openRecord(index,button){
 // Browse only the records in the list that opened the viewer.
 const list=button?.closest('.collection,.timeline,#results,#panel .pad');
 recordOrder=list?[...new Set(Array.from(list.querySelectorAll('[data-action^="record:"]'),el=>R[+el.dataset.action.slice(7)]))]:R;
 viewRecord(recordOrder.indexOf(R[index]));
}
function imageCredit(r){
 if(!r.imageCaption)return '';
 const source=r.imageUrl?'<a href="'+esc(r.imageUrl)+'" target="_blank" rel="noreferrer">Image source ↗</a>':'';
 return '<div class="image-credit">'+esc(r.imageCaption)+source+'</div>';
}
function viewRecord(j){
 rec=(j+recordOrder.length)%recordOrder.length;const r=recordOrder[rec];
 const references=(r.references||[]).map(([title,url])=>'<a href="'+esc(url)+'" target="_blank" rel="noreferrer">'+esc(title)+'</a>').join('');
 dialog('<div class="light"><div class="vtools"><small>'+String(rec+1).padStart(4,'0')+' / '+recordOrder.length+'</small><div>'+round('info','info','Toggle details')+round('dismiss','x','Close')+'</div></div><div class="canvas">'+art(r,true)+'</div>'+btn('prev',icon('prev'),'round side left','Previous artifact')+btn('next',icon('next'),'round side right','Next artifact')+'<div class="varrows"><div class="vcap"><b>'+esc(r.title)+'</b><small>'+esc([r.year,r.source].filter(Boolean).join(' · '))+'</small></div><div class="vzoom">'+round('less','minus','Zoom out')+'<button id="vpct" data-action="size" title="Fit artifact">100%</button>'+round('more','plus','Zoom in')+'</div></div></div><article><small>'+recordMeta(r,r.type)+'</small><h2>'+esc(r.title)+'</h2>'+imageCredit(r)+'<p>'+esc(r.text)+'</p>'+(r.quote?'<small>'+esc(r.label||'Excerpt')+'</small><blockquote dir="auto">'+esc(r.quote)+'</blockquote>':'')+'<p><small>'+esc(r.source)+'<br>'+esc(r.note||'')+'</small></p>'+(r.memoir?btn('memoir','Read manuscript excerpts','row'):r.url?'<a href="'+esc(r.url)+'" target="_blank" rel="noreferrer">Open source</a>':'')+(references?section('Additional sources')+references:'')+r.ids.map(i=>row(i)).join('')+'</article>','viewer');
 if(typeof shareFamily==='function')modal.querySelector('article').insertAdjacentHTML('afterbegin',btn('share','Share artifact','artifact-share'));
 if(recordOrder.length===1)for(const a of ['prev','next'])modal.querySelector('[data-action='+a+']').disabled=true;
 const el=$('.viewer .canvas'),obj=el.firstElementChild;let z=1,dx=0,dy=0;
 const apply=()=>{obj.style.transform='translate('+dx+'px,'+dy+'px) scale('+z+')';$('#vpct').textContent=Math.round(z*100)+'%'};
 const scale=(f,a,b)=>{const rect=el.getBoundingClientRect(),k=Math.max(.5,Math.min(z*f,18))/z;dx+=((a??rect.left+rect.width/2)-rect.left-rect.width/2-dx)*(1-k);dy+=((b??rect.top+rect.height/2)-rect.top-rect.height/2-dy)*(1-k);z*=k;apply()};
 gestures(el,(a,b)=>{dx+=a;dy+=b;apply()},scale);
 modal.querySelector('[data-action=more]').onclick=()=>scale(1.4);modal.querySelector('[data-action=less]').onclick=()=>scale(1/1.4);modal.querySelector('[data-action=size]').onclick=()=>{z=1;dx=dy=0;apply()};
 el.ondblclick=e=>scale(z>1?1/z:2,e.clientX,e.clientY);
}
function readJournal(){
 const sections=['journal','shop','levitt','ann','movies','wedding','letter'].map(id=>{let r=R.find(k=>k.id===id);return '<section><h2>'+esc(r.title)+'</h2><small>'+esc(r.source)+'</small><p>'+esc(r.text)+'</p><blockquote>'+esc(r.quote)+'</blockquote>'+btn('record:'+R.indexOf(r),'View family connections')+'</section>'}).join('');
 dialog('<div class="closer"><small>From the family papers</small>'+round('dismiss','x','Close')+'</div><article class="essay"><div class="byline">Rosalind Miriam Rabino Engels</div><h1>In her own words</h1><p>Rosalind wrote these accounts for her sons, Eric and Emil Engels. She called her parents Al and Anna. The dates below refer to the saved Word files. Each quotation comes from the manuscript named above it.</p>'+sections+'</article>','reading')
}
function search(){
 dialog('<div class="pad"><div class="query">'+icon('search')+'<input type="search" id="q" placeholder="People, places and artifacts" aria-label="Search archive">'+round('dismiss','x','Close')+'</div><div id="results"></div></div>');
 const q=$('#q');q.oninput=()=>{const v=q.value.trim().toLowerCase(),match=s=>s.toLowerCase().includes(v);
 const primary=R.filter(r=>match([r.title,r.year,r.type,r.text,r.quote,r.source,r.url,names(r.ids)].join(' ')));
 const images=R.filter(r=>match([r.imageCaption,r.imageUrl].join(' '))&&!primary.includes(r));
 const found=Object.keys(P).filter(i=>match(P[i].name+' '+(P[i].short||'')+' '+(P[i].dates||'')+' '+[P[i].alias,P[i].birth,P[i].birthplace,P[i].death].join(' '))).map(i=>row(i)).join('')+Object.keys(L).filter(i=>match(L[i][0])).map(i=>btn('place:'+i,esc(L[i][0]),'row')).join('')+primary.concat(images).map(recordRow).join('');
 $('#results').innerHTML=found||'<p class="note">No matches. Try a surname or a year.</p>';$('#results').scrollTop=0};
 q.oninput();q.focus();q.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();e.stopPropagation();$('#results button')?.click()}};
}
function menu(target,contents){
 menuTrigger=target;
 target.setAttribute('aria-expanded','true');
 target.setAttribute('aria-controls','popup');
 popup.innerHTML=contents;popup.hidden=false;
 const b=target.getBoundingClientRect(),below=b.top<innerHeight/2;
 popup.style.maxHeight=Math.max(0,(below?innerHeight-b.bottom:b.top)-18)+'px';
 popup.style.left=Math.max(8,Math.min(innerWidth-popup.offsetWidth-8,b.left))+'px';
 popup.style.top=(below?b.bottom+9:b.top-popup.offsetHeight-9)+'px';
 (popup.querySelector('.active')||popup.querySelector('button')).focus({preventScroll:true});
}
function hideMenu(restore=false){
 popup.hidden=true;
 menuTrigger?.setAttribute('aria-expanded','false');
 if(restore)menuTrigger?.focus({preventScroll:true});
 menuTrigger=null;
}
popup.addEventListener('keydown',e=>{
 const buttons=[...popup.querySelectorAll('button')];
 if(e.key==='Tab'){hideMenu(true);return}
 if(!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
 e.preventDefault();
 const next=buttons.indexOf(document.activeElement)+(e.key==='ArrowUp'?-1:1);
 buttons[e.key==='Home'?0:e.key==='End'?buttons.length-1:(next+buttons.length)%buttons.length].focus();
});
document.addEventListener('pointerdown',e=>{if(!popup.contains(e.target)&&!menuTrigger?.contains(e.target))hideMenu()});
document.addEventListener('click',e=>{
 const t=e.target.closest('[data-action]');if(!t){if(e.target===modal&&modal.className!=='viewer'){const b=modal.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)modal.close()}return}
 const [a,v]=t.dataset.action.split(':');
 const toggleOff=t===menuTrigger;
 const origin=popup.contains(t)?menuTrigger?.dataset.action:null;
 hideMenu(!!origin);
 if(toggleOff)return;
 if(['person','place','record'].includes(a)){if(a==='record')openRecord(+v,t);else{modal.close();openPanel(a+':'+v)}return}
 switch(a){
 case 'view':view=v;render();break;
 case 'reset':filter='All branches';mediaFilter='All artifacts';mode='Fan chart';view='Tree';depth=99;supportedOnly=false;render();break;
 case 'memoir':readJournal();break;
 case 'home':menu(t,'<small>Engels &amp; Stahler<br>'+Object.keys(P).length+' people · '+R.length+' artifacts<br>'+imageCount(R)+' with images</small>'+btn('photographs','Family photographs')+btn('images','Browse images')+btn('memoir','Rosalind’s manuscripts')+btn('reset',icon('fan')+' Reset tree')+btn('about',icon('info')+' About the records')+btn('download',icon('save')+' Download the PDF'));break;
 case 'photographs':case 'images':view='Artifacts';mediaFilter=a==='images'?'With images':'Photographs';filter='All branches';gmode='Gallery';render();break;
 case 'about':dialog('<div class="closer"><h3>About this family tree</h3>'+round('dismiss','x','Close')+'</div><div class="pad bodycopy"><p>Compiled for the Engels and Stahler families in December 2026. Danny confirmed his parents and grandparents. Dotted outlines mark unconfirmed links. Open a name to see the evidence. Relatives beyond a proposed link depend on that link too.</p><p>Start at Danny and follow each branch outward. Each ring shows one generation of direct ancestors. Select a small name inside a wedge to open a sibling or another relative. These names share the space without taking an ancestor’s place. Each branch ends at the earliest relative we can name. Open a profile and choose Family to see siblings and other relatives. A question mark beside a sibling’s name means the link is uncertain. Drag to move, scroll or pinch to zoom, and choose a name for the family record.</p><p>Of the '+R.length+' artifacts, '+imageCount(R)+' include a photo, scan, source excerpt or related record. In Artifacts, choose With images to see them all. Excerpts show text or tables from a digital source. Related shows a different record that helps check the entry. Open a record to zoom in or follow its source link. Some FamilySearch links require sign-in. Two entries can refer to the same page. Typeset excerpts and research notes are reading copies. Source links open external sites.</p><small>Map data © Natural Earth and U.S. Census Bureau. Newsreader is distributed under the SIL Open Font License.</small></div>');break;
 case 'contents':menu(t,[...stage.querySelectorAll('.chapter h2')].map((h,i)=>btn('chapter:'+i,(i+1)+'. '+esc(h.textContent))).join(''));break;
 case 'chapter':{
  const chapter=stage.querySelectorAll('.chapter')[+v];
  stage.scrollTo({top:+v?chapter.offsetTop-100:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});break
 }
 case 'mode':if(view==='Timeline')tmode=v;else gmode=v;render();break;
 case 'media':menu(t,mediaOptions.map(k=>btn('format:'+k,esc(k)+'<span>'+R.filter(r=>visible(r)&&matchesMedia(r,k)).length+'</span>',k===mediaFilter?'active':'')).join(''));break;
 case 'format':mediaFilter=v;render();break;
 case 'filter':menu(t,['All branches','Engels','Stahler'].map(k=>{
  const count=view==='Artifacts'?R.filter(r=>visible(r,k)&&matchesMedia(r,mediaFilter)).length:E.filter(e=>eventVisible(e,k)).length;
  return btn('branch:'+k,k+'<span>'+count+'</span>',k===filter?'active':'')
 }).join(''));break;
 case 'branch':filter=v;render();break;
 case 'chart':menu(t,['Fan chart','Pedigree'].map(k=>btn('style:'+k,k,k===mode?'active':'')).join(''));break;
 case 'style':mode=v;render();break;
 case 'support':supportedOnly=!supportedOnly;depth=99;render();break;
 case 'gens':menu(t,'<small>'+levels(true)+' supported generations<br>Counting Danny as generation one<br>Dotted outlines mark unconfirmed links</small>'+btn('support',supportedOnly?'Include proposed links':'Hide proposed links')+Array.from({length:maxDepth()-1},(_,k)=>btn('depth:'+(k+2),(k+2)+' generations',k+2===Math.min(depth,maxDepth())?'active':'')).join(''));break;
 case 'gin':setGallery(gzoom*1.25);break;case 'gout':setGallery(gzoom*.8);break;case 'greset':setGallery(1);break;
 case 'depth':depth=+v;render();fit();break;
 case 'fit':fit();break;case 'in':magnify(1.25);break;case 'out':magnify(.8);break;
 case 'close':closePanel();break;case 'back':{const prev=historyStack.pop();openPanel(prev.key,prev.tab,false);panel.scrollTop=prev.scroll;break}
 case 'tab':openPanel(selected,v,false);break;
 case 'show':{
  view='Tree';if(!supported(v))supportedOnly=false;
  depth=99;render();
  const el=$('[data-id="'+v+'"]');
  focusTree(el);el.classList.add('chosen');break
 }
 case 'search':search();break;case 'dismiss':modal.close();break;case 'share':shareFamily();break;
 case 'info':modal.classList.toggle('full');break;case 'prev':viewRecord(rec-1);break;case 'next':viewRecord(rec+1);break;case 'download':window.open('Engels-Stahler-Family.pdf?v=ebb4d1b0f465');break;case 'print':window.print();break;
 }
 if(origin&&!modal.open)document.querySelector('[data-action="'+origin+'"]')?.focus({preventScroll:true});
});
window.addEventListener('keydown',e=>{if(modal.open){if(modal.classList.contains('viewer')&&['ArrowRight','ArrowLeft'].includes(e.key))viewRecord(rec+(e.key==='ArrowRight'?1:-1));return}
 if(e.key==='Escape'){if(!popup.hidden)hideMenu(true);else closePanel()}
 if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();search()}
 if(view==='Tree'&&!e.metaKey&&!e.ctrlKey){if(e.key==='+'||e.key==='=')magnify(1.25);if(e.key==='-')magnify(.8);if(e.key==='0')fit()}
});
window.addEventListener('resize',()=>{hideMenu();if(view==='Tree')resizeTree()});
const edition=document.querySelector('meta[name="engels-build"]').content;
function familyURL(build){
 const url=new URL(location.href);
 url.search='?v='+build;
 if(modal.open&&modal.classList.contains('viewer')){
  url.hash='record:'+recordOrder[rec].id;
  return url;
 }
 url.hash=selected || (view==='Tree'?'':'view:'+view);
 if(!selected&&['Artifacts','Timeline'].includes(view)){
  if(filter!=='All branches')url.searchParams.set('branch',filter);
  if(view==='Artifacts'&&mediaFilter!=='All artifacts')url.searchParams.set('media',mediaKeys[mediaFilter]);
  if(view==='Artifacts'&&gmode==='Index'||view==='Timeline'&&tmode==='Everything')url.searchParams.set('mode',view==='Artifacts'?gmode:tmode);
 }
 return url;
}
async function shareFamily(){
 const url=familyURL(edition);
 const title=modal.open&&modal.classList.contains('viewer')?recordOrder[rec].title:selected.startsWith('person:')?P[selected.slice(7)].name+' · Family history':document.title;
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
 const params=new URLSearchParams(location.search);
 if(type==='record')view='Artifacts';
 if(type==='fan'){mode='Fan chart';supportedOnly=false;depth=99}
 if(view==='Artifacts'||view==='Timeline'){
  filter=['Engels','Stahler'].includes(params.get('branch'))?params.get('branch'):'All branches';
  if(view==='Artifacts'){
   mediaFilter=mediaOptions.find(k=>mediaKeys[k]===params.get('media'))||'All artifacts';
   gmode=params.get('mode')==='Index'?'Index':'Gallery';
  }else tmode=params.get('mode')==='Everything'?'Everything':'Highlights';
 }
 render();
 if(type==='fan'&&Object.hasOwn(P,id)&&slot(id)){
  // A branch includes its starting wedge and every occupied ancestor wedge beyond it.
  const prefix=slot(id).toString(2);
  const boxes=[...stage.querySelectorAll('.sector')].filter(el=>slot(el.dataset.id).toString(2).startsWith(prefix)).map(el=>el.getBoundingClientRect());
  if(boxes.length){
   const left=Math.min(...boxes.map(b=>b.left)),top=Math.min(...boxes.map(b=>b.top));
   const right=Math.max(...boxes.map(b=>b.right)),bottom=Math.max(...boxes.map(b=>b.bottom));
   const a=((left+right)/2-x)/zoom,c=((top+bottom)/2-y)/zoom;
   zoom=Math.min(1.65,zoom*(innerWidth-36)/(right-left),zoom*Math.max(160,innerHeight-285)/(bottom-top));
   x=layout.viewport.cx-a*zoom;y=layout.viewport.cy-c*zoom;transform();
   $('.touchhelp')?.remove();
  }
 }
 if(type==='record'){
  const index=R.findIndex(r=>r.id===id);
  if(index>=0)openRecord(index);
 }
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
