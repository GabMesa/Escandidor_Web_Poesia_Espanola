import {escapeHtml as h,latestVersion} from './model.js';

// Offsets are UTF-16 positions, as in the workshop textarea. Never store editable HTML.
export function fingerprint(text){
  let hash=2166136261;
  for(let i=0;i<text.length;i++)hash=Math.imul(hash^text.charCodeAt(i),16777619);
  return text.length+'-'+(hash>>>0);
}
export function readDraft(root){
  let value='';
  const runs=[];
  function visit(parent,flags){
    let afterBlock=false;
    for(const node of parent.childNodes){
      const block=node.nodeName==='DIV'||node.nodeName==='P';
      if(node.previousSibling&&(block||afterBlock))value+='\n';
      if(node.nodeType===3){
        const start=value.length;
        value+=node.data;
        if(flags&&value.length>start){
          const last=runs.at(-1);
          if(last&&last[1]===start&&last[2]===flags)last[1]=value.length;
          else runs.push([start,value.length,flags]);
        }
      }else if(node.nodeName==='BR'){
        if(node.nextSibling)value+='\n';
      }else{
        const style=node.style;
        let mask=flags|({B:1,STRONG:1,I:2,EM:2,U:4}[node.nodeName]||0);
        if(style?.fontWeight==='bold'||Number(style?.fontWeight)>=600)mask|=1;
        if(style?.fontStyle==='italic')mask|=2;
        if(style?.textDecoration?.includes('underline'))mask|=4;
        visit(node,mask);
      }
      afterBlock=block;
    }
  }
  visit(root,0);
  return {value,runs};
}
function wrap(text,mask){
  let html=h(text);
  if(mask&1)html='<b>'+html+'</b>';
  if(mask&2)html='<i>'+html+'</i>';
  if(mask&4)html='<u>'+html+'</u>';
  return html;
}
export function formatPoem(text,runs=[],reading=false){
  let offset=0,index=0,quote=false;
  const lines=text.split('\n').map(line=>{
    const prefix=reading?line.match(/^\s*> ?/)?.[0]:'';
    const end=offset+line.length;
    let pos=offset+(prefix?.length||0),out='';
    while(index<runs.length&&runs[index][1]<=pos)index++;
    for(let j=index;j<runs.length&&runs[j][0]<end;j++){
      const [start,stop,mask]=runs[j];
      if(start>pos)out+=h(text.slice(pos,start));
      out+=wrap(text.slice(Math.max(pos,start),Math.min(end,stop)),mask);
      pos=Math.min(stop,end);
    }
    out+=h(text.slice(pos,end));offset=end+1;
    if(!reading)return out;
    const boundary=prefix?(quote?'\n':'<blockquote>'):(quote?'</blockquote>':'');
    quote=!!prefix;
    return boundary+(quote?out:'<div>'+(out||'&nbsp;')+'</div>');
  });
  return lines.join(reading?'':'\n')+(quote?'</blockquote>':'');
}

// Version IDs can change on sync. A new revision supersedes a historical choice.
const revision=v=>String(v.savedAt||'')+'|'+fingerprint(v.poemText||'');
export function sharedVersion(poem,folios){
  const latest=latestVersion(poem);
  const choice=folios?.versionChoices?.find(item=>item.id===poem.id);
  if(!choice||!latest||choice.latest!==revision(latest))return latest;
  return poem.versions.find(v=>revision(v)===choice.selected)||latest;
}
export function chooseSharedVersion(poem,id,folios){
  const latest=latestVersion(poem);
  const selected=poem.versions.find(v=>String(v.id)===String(id))||latest;
  const choices=(folios.versionChoices||[]).filter(item=>item.id!==poem.id);
  if(selected!==latest)choices.push({id:poem.id,selected:revision(selected),latest:revision(latest)});
  folios.versionChoices=choices;
}
