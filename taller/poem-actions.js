// Membership changes never clone a poem or edit its versions or references.
// Validate the entire selection against current data before publishing any change.
export function changeMemberships(localTags,poems,{origin,targets=[]}){
  if(!poems.length||(!origin&&!targets.length)||targets.includes(origin))return null;
  const next={...localTags};
  for(const poem of poems){
    const current=localTags[poem.id]??poem.tags??[];
    if(origin&&!current.includes(origin))return null;
    next[poem.id]=[...new Set([...current.filter(tag=>tag!==origin),...targets])];
  }
  return next;
}
