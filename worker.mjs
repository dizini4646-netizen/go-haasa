import {route,admin} from './admin.mjs'
import {api} from './api.mjs'
export default {
  fetch(request,env){
    const path=new URL(request.url).pathname
    if(path===route||path===route+"/")return admin(request,env)
    if(path==='/'||path==='/index.html'||path==='/winner.jpg'||path==='/share-10.png'||path==='/title.png'||path==='/subtitle.png')return env.ASSETS.fetch(request)
    return api(request,env)
  }
}
