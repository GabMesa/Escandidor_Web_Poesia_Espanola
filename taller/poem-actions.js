// Membership changes never clone a poem or edit its versions or references.
// Validate the entire selection against current data before publishing any change.
export function changeMemberships(localTags,poems,{origin,targets=[],remove=[],catalog}){
  if(!poems.length||(!origin&&!targets.length&&!remove.length)||targets.includes(origin))return null;
  if(catalog&&[...targets,...remove,origin].some(tag=>tag&&!catalog.includes(tag)))return null;
  const next={...localTags};
  for(const poem of poems){
    const current=localTags[poem.id]??poem.tags??[];
    if(origin&&!current.includes(origin))return null;
    next[poem.id]=[...new Set([...current.filter(tag=>tag!==origin&&!remove.includes(tag)),...targets])];
  }
  return next;
}
