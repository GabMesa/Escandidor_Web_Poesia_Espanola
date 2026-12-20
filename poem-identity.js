import {isValidPoemTitle,poemTitleKey} from './poem-policy.js';

export const occupiedTitle = 'Ya existe un poema con ese título. Las mayúsculas y los espacios extra no lo diferencian. Elegí otro título.';

export function matchingKeys(poems,title) {
  const target=poemTitleKey(title);
  return Object.keys(poems).filter(key=>{
    const versions=poems[key];
    return Array.isArray(versions) && versions.length &&
      poemTitleKey(versions.find(v=>v.poemTitle?.trim())?.poemTitle || key)===target;
  });
}

// Only an explicitly loaded version authorizes writing to an existing key.
export function resolveSaveKey(poems,title,key,versionId,createKey) {
  if(key || versionId){
    if(!key || !versionId || !poems[key]?.some(v=>String(v.id)===versionId))
      throw Error('La versión ya no está disponible. Volvé a abrir el poema.');
  }
  if(matchingKeys(poems,title).some(other=>other!==key))throw Error(occupiedTitle);
  if(key)return key;
  let fresh;
  do { fresh=createKey(); } while(Object.hasOwn(poems,fresh));
  return fresh;
}

export function renameError(poems,id,title) {
  if(!isValidPoemTitle(title))return 'Escribí un título válido distinto de «Sin título».';
  if(!poems.some(p=>p.id===id))return 'El poema ya no está disponible.';
  return poems.some(p=>p.id!==id && poemTitleKey(p.title)===poemTitleKey(title)) ? occupiedTitle : '';
}
