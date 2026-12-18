let active=0,design=0;
const styles=['Pradera','Archivo','Nocturno','Estudio','Taller de papel'],kinds=['Espiral','Dosier','Clásico','Libreta','Artesanal'],colors=['#305652','#965134','#17394a','#45393a','#a45336'];
folios.push({title:'Rambla',ids:[0,5,3]},{title:'Ausencias',ids:[1,4,7]});
const paintings=arts.map(a=>'../assets/'+a+'.jpg');
folios.forEach((f,i)=>Object.assign(f,{kind:i,img:paintings[[0,1,2,0,1][i]]}));
const binding=k=>'<div class="binding">'+(k===0?'<i></i>'.repeat(16):'')+'</div>';
$('#modes').innerHTML=styles.map((s,i)=>button('design',s,i)).join('');
$('#scene').innerHTML=folios.map((f,i)=>`<div class="vol" data-a="choose" data-n="${i}"><div class="rear"></div><div class="bottom"></div><div class="lateral"></div><div class="spine"></div><div class="front"></div></div>`).join('');
function stack(){
 document.body.dataset.look=design;
 document.querySelectorAll('#modes button').forEach((b,i)=>b.className=i===design?'chosen':'');
 document.querySelectorAll('.vol').forEach((b,i)=>{
 const side=(i-active+7)%5-2,f=folios[i];
 b.style.setProperty('--side',side);b.style.setProperty('--dist',Math.abs(side));
 b.style.setProperty('--cloth',colors[f.kind]);b.dataset.kind=f.kind;
 b.style.setProperty('--pic','url("'+f.img+'")');
 b.querySelector('.front').innerHTML='<div class="pic"></div><b class="'+(f.title.length>8?'long':'')+'">'+esc(f.title)+'</b><em>'+ids(i).length+' poemas</em>'+binding(f.kind);
 });
 const f=folios[active];
 $('#info').innerHTML=button('cycle','←',-1)+'<div><span class="cap">'+kinds[f.kind]+' · 0'+(active+1)+' / 05</span><strong>'+esc(f.title)+'</strong></div>'+button('cycle','→',1)+button('custom','Personalizar')+(f.ids.length?button('unfold','Abrir folio ↗','','primary'):button('new','Nuevo poema','','primary'));
}
function custom(){
 const f=folios[active];
 modal('Personalizar folio','<label>Nombre<input type="text" required maxlength="26" value="'+esc(f.title)+'"></label><label>Encuadernación　<select id="kind">'+kinds.map((k,i)=>'<option value="'+i+'" '+(i===f.kind?'selected':'')+'>'+k+'</option>').join('')+'</select></label><label>Imagen　<select id="art">'+['Conservar portada','El Temerario','Pradera','Cipreses'].map((s,i)=>'<option value="'+i+'">'+s+'</option>').join('')+'</select></label><label>O elegí una imagen propia<input type="file" accept="image/png,image/jpeg,image/webp"></label>',()=>{
 const name=$('form input').value.trim();if(!name)return;
 f.title=name;f.kind=+$('#kind').value;
 const file=$('input[type=file]').files[0],art=+$('#art').value;
 if(file||art){if(f.img.startsWith('blob:'))URL.revokeObjectURL(f.img);f.img=file?URL.createObjectURL(file):paintings[art-1]}
 dialog.close();draw()
 },'Aplicar cambios');
}
function unfold(){
 const b=document.querySelectorAll('.vol')[active],i=active,k=folios[i].kind;
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return openPage(i);
 const t=b.querySelector('.front');
 b.animate([{scale:1},{scale:1.13}],{duration:620});
 t.style.transformOrigin=k===1?'bottom':k===4?'9% center':'left';
 t.animate([{transform:'translateZ(var(--d))'},{transform:'translateZ(var(--d)) '+(k===1?'rotateX(-106deg)':'rotateY('+(k===0?-171:-133)+'deg)')}],{duration:620,easing:'ease-in-out'}).onfinish=()=>{if(active===i&&!table&&folder===null&&!dialog.open)openPage(i)};
}
function compare(){
 const vs=poems[poem].vs;
 modal('V'+version+' y V'+(version+1),[version-1,version].map(j=>'<h4>V'+(j+1)+' · '+vs[j].date+'</h4><p style="white-space:pre-wrap;font:20px Mesa">'+vs[j].text.split('\n').map((s,i)=>vs[version-1].text.split('\n')[i]===s||j!==version?esc(s):'<mark>'+esc(s)+'</mark>').join('\n')+'</p>').join(''))
}
function exportText(){
 const p=poems[poem],link=document.createElement('a');link.download=p.title+'-V'+(version+1)+'.txt';link.href=URL.createObjectURL(new Blob([p.title+'\n\n'+p.vs[version].text],{type:'text/plain'}));link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}

function order(){
 const all=ids(folder);
 modal(title(folder),all.map((id,j)=>'<div class="order">'+button('read',(j+1)+'　'+esc(poems[id].title),folder+':'+id,'flat')+(folder>=0?`<button type="button" data-a="up" data-n="${j}" aria-label="Subir hoja" ${j?'':'disabled'}>↑</button><button type="button" data-a="down" data-n="${j}" aria-label="Bajar hoja" ${j===all.length-1?'disabled':''}>↓</button>`:'')+'</div>').join(''));
}
let startX,startY,swiped=false;
$('#stage').addEventListener('touchstart',e=>{startX=e.touches[0].clientX;startY=e.touches[0].clientY},{passive:true});
$('#stage').addEventListener('touchend',e=>{let dx=e.changedTouches[0].clientX-startX;if(Math.abs(dx)>42&&Math.abs(dx)>Math.abs(e.changedTouches[0].clientY-startY)){swiped=true;active=(active+(dx<0?1:4))%5;stack();setTimeout(()=>swiped=false,400)}},{passive:true});
document.addEventListener('keydown',e=>{if(folder===null&&!dialog.open&&!table&&['ArrowLeft','ArrowRight'].includes(e.key)){active=(active+(e.key==='ArrowRight'?1:4))%5;stack()}});

