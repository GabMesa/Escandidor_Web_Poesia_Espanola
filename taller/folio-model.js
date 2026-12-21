import {moveNote} from './poem-notes.js';
// Membership stays in the existing tag catalog. Only presentation and order are new.
import {changeMemberships} from './poem-actions.js';

export const bindings = [
  {id:'spiral',label:'Espiral',variants:['Paisaje','Tinta']},
  {id:'dossier',label:'Dosier',variants:['Kraft','Salvia']},
  {id:'classic',label:'Tapa dura',variants:['Medianoche','Borgoña']},
  {id:'notebook',label:'Libreta',variants:['Marfil','Lavanda']},
  {id:'stitched',label:'Costura japonesa',variants:['Arena','Celeste']},
  {id:'rings',label:'Carpeta de anillas',variants:['Petróleo','Terracota']}
];
export const pictures = [
  ['river','El Temerario','turner-temeraire'],
  ['field','Pradera','zimmermann-pradera'],
  ['trees','Cipreses','van-gogh-cipreses']
];
export function imageSource(value){
  const local=pictures.find(([key])=>key===value);
  if(local)return '/assets/'+local[2]+'.jpg';
  if(typeof value!=='string'||value.length>2048)return '';
  try{
    const url=new URL(value);
    if(url.protocol==='https:'&&!url.username&&!url.password)return url.href;
  }catch{}
  return '';
}
export function validLayout(layout){
  return layout && [1,2,3].includes(layout.columns) && ['left','center','right'].includes(layout.align)
    && [1.2,1.4,1.7].includes(layout.spacing) && ['A4','A5','Carta'].includes(layout.paper);
}
export const defaultLayout={columns:1,align:'left',spacing:1.4,paper:'A4'};
function validSections(list){
  if(!Array.isArray(list)||list.length>100)return false;
  const ids=new Set();
  for(const section of list){
    if(!section||typeof section.name!=='string'||!section.name.trim()||section.name.length>60||!Array.isArray(section.ids))return false;
    for(const id of section.ids){
      if(typeof id!=='string'||id.length>250||ids.has(id)||ids.size>=3000)return false;
      ids.add(id);
    }
  }
  return true;
}
function validFormat(format){
  if(!format||typeof format.id!=='string'||format.id.length>250||typeof format.key!=='string'
    ||!/^\d{1,10}-\d{1,10}$/.test(format.key)||!Array.isArray(format.runs)||format.runs.length>5000)return false;
  let previous=0;
  return format.runs.every(run=>{
    if(!Array.isArray(run)||run.length!==3||!run.every(Number.isSafeInteger))return false;
    const [start,end,mask]=run;
    if(start<previous||end<=start||end>parseInt(format.key,10)||mask<1||mask>7)return false;
    previous=end;
    return true;
  });
}
export function validFolios(value){
  if(!value||!Array.isArray(value.items)||value.items.length>202||!imageSource(value.background))return false;
  if(value.versionChoices!==undefined&&(!Array.isArray(value.versionChoices)||value.versionChoices.length>3000||
    !value.versionChoices.every(entry=>entry&&['id','selected','latest'].every(k=>typeof entry[k]==='string'&&entry[k].length<=250))))return false;
  if(value.formats!==undefined&&(!Array.isArray(value.formats)||value.formats.length>3000||!value.formats.every(validFormat)))return false;
  if(value.archived!==undefined&&(!Array.isArray(value.archived)||value.archived.length>200||
    new Set(value.archived).size!==value.archived.length||
    value.archived.some(id=>typeof id!=='string'||!id.startsWith('tag:')||!id.slice(4).trim()||id.length>64)))return false;
  if(value.shelf!==undefined&&(!Array.isArray(value.shelf)||value.shelf.length>202||value.shelf.some(id=>typeof id!=='string'||id.length>64)))return false;
  return value.items.every(item=>item&&typeof item.id==='string'&&item.id.length<=64
    &&(!('label' in item)||(typeof item.label==='string'&&item.label.length<=60))
    &&bindings.some(b=>b.id===item.kind&&Number.isInteger(item.variant)&&b.variants[item.variant])
    &&(item.size===undefined||(Number.isInteger(item.size)&&item.size>=14&&item.size<=40))
    &&(item.layout===undefined||validLayout(item.layout))
    &&(item.sections===undefined||validSections(item.sections))
    &&(item.font===undefined||['mesa','classic','sans'].includes(item.font))
    &&(item.leaf===undefined||(Number.isSafeInteger(item.leaf)&&item.leaf>=0))
    &&(!item.bookmark||(typeof item.bookmark==='string'&&item.bookmark.length<=250))
    &&imageSource(item.image)&&Array.isArray(item.order)&&item.order.length<=3000
    &&item.order.every(id=>typeof id==='string'&&id.length<=250));
}
export function folioList(tags,poems,prefs){
  const groups=[{id:'all',name:'Todos los poemas',rows:poems},
    ...tags.map(tag=>({id:'tag:'+tag,tag,name:tag,rows:poems.filter(p=>p.tags.includes(tag))})),
    {id:'none',name:'Sin folio',rows:poems.filter(p=>!p.tags.length)}];
  const positions=new Map((prefs?.shelf||[]).map((id,i)=>[id,i]));
  return groups.map((group,i)=>{
    const saved=prefs?.items?.find(item=>item.id===group.id);
    const positions=new Map((saved?.order||[]).map((id,j)=>[id,j]));
    const rank=p=>positions.get(p.id)??Infinity;
    const sections=saved?.sections||[],sectionOf=new Map();
    sections.forEach((section,i)=>section.ids.forEach(id=>sectionOf.set(id,i)));
    const sectionRank=p=>sectionOf.get(p.id)??sections.length;
    return {...group,sections,sectionOf,layout:{...defaultLayout,...saved?.layout},size:saved?.size||23,font:saved?.font||'mesa',name:saved?.label||group.name,kind:saved?.kind||['spiral','dossier','rings'][i%3],
      image:saved?.image||pictures[i%pictures.length][0],variant:saved?.variant||0,
      rows:[...group.rows].sort((a,b)=>sectionRank(a)-sectionRank(b)||rank(a)-rank(b))};
  }).filter(group=>!group.tag||!prefs?.archived?.includes(group.id)).sort((a,b)=>(positions.get(a.id)??Infinity)-(positions.get(b.id)??Infinity));
}
export function rekeyFolioPoems(data,from,to){
  let changed=false;
  for(const choice of data.preferences?.folios?.versionChoices||[]){
    if(choice.id===from){choice.id=to;changed=true}
  }
  for(const format of data.preferences?.folios?.formats||[]){
    if(format.id===from){format.id=to;changed=true}
  }
  for(const item of data.preferences?.folios?.items||[]){
    for(const section of item.sections||[]){
      if(section.ids.includes(from)){
        const exists=item.sections.some(s=>s.ids.includes(to));
        section.ids=section.ids.flatMap(id=>id!==from?[id]:exists?[]:[to]);
        changed=true;
      }
    }
    if(item.bookmark===from){item.bookmark=to;changed=true}
    if(item.order.includes(from)){item.order=[...new Set(item.order.map(id=>id===from?to:id))];changed=true;}
  }
  return changed;
}
export function renameFolio(data,old,next){
  const items=data.preferences?.folios?.items;
  if(!items||old===next)return;
  const prefs=data.preferences.folios;
  if(prefs.archived?.includes('tag:'+old)){
    prefs.archived=withArchive(prefs,old,false).archived;
    if(next)prefs.archived=withArchive(prefs,next,true).archived;
  }
  if(prefs.shelf)prefs.shelf=[...new Set(prefs.shelf.flatMap(id=>id!=='tag:'+old?[id]:next?['tag:'+next]:[]))];
  const i=items.findIndex(item=>item.id==='tag:'+old);
  if(i<0)return;
  const [source]=items.splice(i,1);
  if(!next)return;
  const target=items.find(item=>item.id==='tag:'+next);
  if(target)target.order=[...new Set([...target.order,...source.order])];
  else items.push({...source,label:next,id:'tag:'+next});
}

// A partial restore must not roll back organization done since the deletion.
export function splitPoemFolios(groups,poem){
  const custom=(groups||[]).filter(f=>f.tag);
  const tags=new Set(poem?.tags||[]);
  return {
    inFolios:custom.filter(f=>tags.has(f.tag)),
    outFolios:custom.filter(f=>!tags.has(f.tag))
  };
}
export function togglePoemFolio(data,poem,tag){
  if(!poem||!tag)return {added:false,tags:[]};
  const current=data.localTags[poem.id]??poem.tags??[];
  const present=current.includes(tag);
  const next=changeMemberships(data.localTags,[poem],present?{origin:tag}:{targets:[tag]})[poem.id];
  data.localTags[poem.id]=next;
  return {added:!present,tags:next};
}
export function restorePoemLinks(data,from,to,fallbackTags=[],restoredVersions=[]){
  if(!to)return;
  if(from?.startsWith('poem:')&&to.startsWith('poem:')){
    const remap=new Map(restoredVersions.map(v=>['cloud-'+from.slice(5)+'-'+v.from,'cloud-'+to.slice(5)+'-'+v.to]));
    for(const contest of data.contests||[])for(const selection of contest.selections){
      if(selection.poemId===from&&remap.has(selection.versionId))selection.versionId=remap.get(selection.versionId);
    }
  }
  if(!from||from===to){
    data.localTags[to]??=[...fallbackTags];
    return;
  }
  moveNote(data,from,to);
  rekeyFolioPoems(data,from,to);
  data.localTags[to]=[...new Set([...(data.localTags[to]||[]),...(data.localTags[from]??fallbackTags)])];
  delete data.localTags[from];
  const colors=data.preferences?.poemColors;
  if(colors?.[from]){
    colors[to]??=colors[from];
    delete colors[from];
  }
  for(const contest of data.contests||[])for(const selection of contest.selections){
    if(selection.poemId===from)selection.poemId=to;
  }
}

export function withArchive(prefs={background:'field',items:[]},tag,archive){
  const archived=new Set(prefs.archived);
  if(archive)archived.add('tag:'+tag);
  else archived.delete('tag:'+tag);
  return {...prefs,archived:[...archived]};
}
