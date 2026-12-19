let active=0,design=0;
const styles=['Pila','Abanico','Archivo','Galería','Elásticos'];
$('#modes').innerHTML=styles.map((s,i)=>button('design',s,i)).join('');
$('#scene').innerHTML=folios.map((f,i)=>`<div class="volume" data-a="choose" data-n="${i}"><i class="back"></i><i class="spine">${f.title}　✦　0${i+1}</i><i class="edge"></i><i class="side"></i><div class="face"><div class="art"></div><small>FOLIO　0${i+1}</small><b>${f.title}</b><em></em></div></div>`).join('');
let last=0,lastDesign=0;
function stack(){
 const turn=active!==last&&design===lastDesign&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
 if(turn){
 const volumes=document.querySelectorAll('.volume');
 const outgoing=volumes[last],incoming=volumes[active];
 if(design===0||design===4){
 outgoing.animate([{translate:'0 0 0'},{translate:'-21cqw -5cqw 9cqw',offset:.32},{translate:'-19cqw 2cqw -7cqw',offset:.63},{translate:'0 0 0'}],{duration:790,easing:'ease-in-out'});
 incoming.animate([{translate:'0 0 0'},{translate:'14cqw -6cqw 5cqw'},{translate:'0 0 0'}],{duration:790,easing:'ease-in-out'});
 }else if(design===2)outgoing.animate([{translate:'0 0'},{translate:'22cqw 12cqw'},{translate:'0 0'}],{duration:780,easing:'ease-in-out'});
 }
 last=active;lastDesign=design;
 $('#folders').dataset.style=design;
 document.querySelectorAll('#modes button').forEach((b,i)=>b.className=i===design?'chosen':'');
 document.querySelectorAll('.volume').forEach((b,i)=>{
 const r=(i-active+3)%3;
 b.style.setProperty('--r',[1,3].includes(design)?Math.min(1,r):r);
 b.style.setProperty('--s',r===2?-1:r);
 b.querySelector('em').textContent=ids(i).length+' poemas';
 });
 const list=ids(active);
 $('#info').innerHTML=`<div class="row"><span class="cap">Folio 0${active+1} / 03</span><div>${button('cycle','←',-1)} ${button('cycle','→',1)}</div></div>
 <h2>${title(active)}</h2><p>${list.length?'“'+esc(poems[list[0]].vs.at(-1).text.split('\n')[0])+'”':'Folio vacío'}</p>
 ${list.map((id,j)=>button('read','<span>0'+(j+1)+'　'+esc(poems[id].title)+'</span><small>'+poems[id].vs.length+' versiones</small>',active+':'+id,'entry')).join('')}
 ${list.length?button('unfold','Abrir folio　↗',active,'primary'):button('new','Nuevo poema','','primary')}`;
}
function unfold(){
 if(!ids(active).length)return;
 const el=document.querySelectorAll('.face')[active],i=active;
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return openPage(i);
 el.animate([{transform:'translateZ(var(--d)) rotateY(0)'},{transform:'translateZ(var(--d)) rotateY(-128deg)'}],{duration:470,easing:'ease-in-out'}).onfinish=()=>{if(active===i&&!table&&folder===null&&!dialog.open)openPage(i)};
}
function order(){
 const all=ids(folder);
 modal(title(folder),all.map((id,j)=>'<div class="order">'+button('read',(j+1)+'　'+esc(poems[id].title),folder+':'+id,'flat')+(folder>=0?`<button type="button" data-a="up" data-n="${j}" aria-label="Subir hoja" ${j?'':'disabled'}>↑</button><button type="button" data-a="down" data-n="${j}" aria-label="Bajar hoja" ${j===all.length-1?'disabled':''}>↓</button>`:'')+'</div>').join(''));
}
let startX,startY,swiped=false;
$('#stage').addEventListener('touchstart',e=>{startX=e.touches[0].clientX;startY=e.touches[0].clientY},{passive:true});
$('#stage').addEventListener('touchend',e=>{let dx=e.changedTouches[0].clientX-startX;if(Math.abs(dx)>42&&Math.abs(dx)>Math.abs(e.changedTouches[0].clientY-startY)){swiped=true;active=(active+(dx<0?1:2))%3;stack();setTimeout(()=>swiped=false,400)}},{passive:true});
document.addEventListener('keydown',e=>{if(folder===null&&!dialog.open&&!table&&['ArrowLeft','ArrowRight'].includes(e.key)){active=(active+(e.key==='ArrowRight'?1:2))%3;stack()}});

