import {jsonResponse,requireUser} from '../_lib/helpers.js';
import {getSyncStatus} from '../_lib/sync-revision.js';

export async function onRequestGet({request,env}) {
  const {user,error}=await requireUser(request,env);
  if(error)return error;
  const {revision,changeCursor}=await getSyncStatus(env.escandidor_db,user.id);
  return jsonResponse({ok:true,revision,changeCursor},
    {headers:{'Cache-Control':'no-store','Vary':'Cookie'}});
}
