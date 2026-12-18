// Rebase only local changes onto the current server revision.
function mergeOrder(base,local,remote){
  // Keep a deliberate reorder while retaining insertions from the other session.
  const original=new Set(base),left=new Set(local),right=new Set(remote);
  const retained=list=>list.filter(id=>original.has(id)&&left.has(id)&&right.has(id));
  const localMoved=JSON.stringify(retained(local))!==JSON.stringify(retained(base));
  const primary=localMoved?local:remote,secondary=localMoved?remote:local;
  const kept=primary.filter(id=>!original.has(id)||(left.has(id)&&right.has(id)));
  const anchors=new Set(kept),before=new Map();
  let pending=[];
  for(const id of secondary){
    if(anchors.has(id)){
      if(pending.length)before.set(id,pending);
      pending=[];
    }else if(!original.has(id))pending.push(id);
  }
  const result=kept.flatMap(id=>[...(before.get(id)||[]),id]).concat(pending);
  return result;
}

function mergeSections(base,local,remote){
  // Sections have names rather than IDs. Prefer the local destination for
  // simultaneous moves of the same poem, never put it in two sections.
  const index=sections=>new Map(sections.map(s=>[s.name,s.ids]));
  const [b,l,r]=[base,local,remote].map(index);
  if(b.size!==base.length||l.size!==local.length||r.size!==remote.length)return structuredClone(local);
  const names=mergeOrder([...b.keys()],[...l.keys()],[...r.keys()]);
  const locations=sections=>new Map(sections.flatMap(s=>s.ids.map(id=>[id,s.name])));
  const [before,left,right]=[base,local,remote].map(locations);
  return names.map(name=>{
    const ids=mergeOrder(b.get(name)||[],l.get(name)||[],r.get(name)||[]);
    return {name,ids:ids.filter(id=>{
      const destination=left.get(id)!==before.get(id)?left.get(id):right.get(id);
      return destination===name;
    })};
  });
}

export function mergeWorkshop(base, local, remote, field='') {
  const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  if(equal(local,base))return structuredClone(remote);
  if(equal(remote,base)||equal(local,remote))return structuredClone(local);
  if(base===undefined&&Array.isArray(local)&&Array.isArray(remote))base=[];
  if(Array.isArray(local)&&Array.isArray(remote)&&Array.isArray(base)){
    if(field==='sections')return mergeSections(base,local,remote);
    const keyed=[...base,...local,...remote].every(v=>v&&typeof v==='object'&&typeof v.id==='string');
    if(keyed){
      const index=items=>new Map(items.map(v=>[field==='formats'?JSON.stringify([v.id,v.key]):v.id,v]));
      const b=index(base),l=index(local),r=index(remote);
      return [...new Set([...r.keys(),...l.keys()])].map(id=>mergeWorkshop(b.get(id),l.get(id),r.get(id))).filter(v=>v!==undefined);
    }
    if(['order','shelf','ids'].includes(field)&&[...base,...local,...remote].every(v=>typeof v==='string'))return mergeOrder(base,local,remote);
    if([...base,...local,...remote].every(v=>typeof v==='string'))return [...new Set([...remote.filter(v=>!base.includes(v)||local.includes(v)),...local.filter(v=>!base.includes(v))])];
    return structuredClone(local);
  }
  if(local&&remote&&typeof local==='object'&&typeof remote==='object'&&!Array.isArray(local)&&!Array.isArray(remote)){
    return Object.fromEntries([...new Set([...Object.keys(remote),...Object.keys(local)])].map(key=>[key,mergeWorkshop(base?.[key],local[key],remote[key],key)]).filter(([,v])=>v!==undefined));
  }
  return structuredClone(local);
}
