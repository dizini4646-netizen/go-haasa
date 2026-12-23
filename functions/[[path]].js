import {api} from '../api.mjs'
export function onRequest({request,env,next}){
  const path=new URL(request.url).pathname
  if(path==='/ranking'||path.startsWith('/archive/')||path.startsWith('/cheer/'))return api(request,env)
  if(['/','/index.html','/winner.jpg','/title.png','/subtitle.png','/favicon.ico','/OFL.txt'].includes(path))return next()
  return new Response('Not found',{status:404})
}
