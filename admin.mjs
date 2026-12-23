import {setup} from './api.mjs'
import {dayOf} from './game.mjs'

export const route='/rhksflwkdydvpdlwl'
const reply=(data,status=200)=>Response.json(data,{status,headers:{'cache-control':'no-store'}})
const fail=(error,status=400)=>reply({error},status)
const conflict=()=>fail('다른 곳에서 기록이 변경됐어요. 다시 불러와 주세요.',409)
const valid=n=>Number.isSafeInteger(n)&&n>=0&&n<=999999999999
const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
const dayOK=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d&&d<=dayOf(Date.now())

async function controls(db,data){
  await setup(db)
  const {action,id,day,rows}=data
  const sql=(q,...args)=>db.prepare(q).bind(...args)
  if(action==='player'||action==='savePlayer'){
    if(typeof id!=='string'||!uuid.test(id))return fail('브라우저 ID를 확인하세요.')
    const query='SELECT total,points,upgrades,revision FROM go_players WHERE visitor=?'
    if(action==='player')return reply(await sql(query,id).first()||{total:0,points:0,upgrades:0,revision:null})
    const {total,points,upgrades,revision}=data
    if(!valid(total)||!valid(points)||!valid(upgrades)||upgrades>1023||
      !(revision===null||typeof revision==='string'&&uuid.test(revision)))return fail('입력값을 확인하세요.')
    const next=crypto.randomUUID()
    const result=revision===null?
      await sql('INSERT OR IGNORE INTO go_players(visitor,total,points,upgrades,last,revision) VALUES(?,?,?,?,0,?)',id,total,points,upgrades,next).run():
      await sql('UPDATE go_players SET total=?,points=?,upgrades=?,revision=? WHERE visitor=? AND revision=?',total,points,upgrades,next,id,revision).run()
    return result.meta.changes===1?reply({total,points,upgrades,revision:next}):conflict()
  }
  if(!dayOK(day))return fail('날짜를 확인하세요.')
  const load=async()=>{
    const {results}=await sql('SELECT sign,people,clicks FROM go_ranks WHERE day=? ORDER BY sign',day).all()
    return results.map(r=>[r.sign,r.people,r.clicks])
  }
  if(action==='day')return reply({rows:await load()})
  if(action!=='saveDay'||!Array.isArray(rows)||rows.length>12||
    rows.some(r=>!Array.isArray(r)||r.length!==3||!r.every(valid)||r[0]>=12)||
    new Set(rows.map(r=>r[0])).size!==rows.length)return fail('순위 입력값을 확인하세요.')
  // Check the previous snapshot and replace only this date in a single D1 transaction.
  const before=await load()
  if(JSON.stringify(before)!==JSON.stringify(data.before))return conflict()
  const nonce=crypto.randomUUID()
  await db.prepare('CREATE TABLE IF NOT EXISTS go_admin_guard(token TEXT PRIMARY KEY)').run()
  const result=await db.batch([
    sql(`INSERT INTO go_admin_guard SELECT ? WHERE
      (SELECT json_group_array(json_array(sign,people,clicks)) FROM
       (SELECT * FROM go_ranks WHERE day=? ORDER BY sign))=?`,nonce,day,JSON.stringify(before)),
    sql('DELETE FROM go_ranks WHERE day=? AND EXISTS(SELECT 1 FROM go_admin_guard WHERE token=?)',day,nonce),
    ...rows.map(([sign,people,clicks])=>sql(`INSERT INTO go_ranks(day,sign,people,clicks)
      SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM go_admin_guard WHERE token=?)`,day,sign,people,clicks,nonce)),
    sql('DELETE FROM go_admin_guard WHERE token=?',nonce)
  ])
  return result[0].meta.changes===1?reply({rows:await load()}):conflict()
}

async function equals(a,b){
  const digest=s=>crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))
  const [left,right]=await Promise.all([digest(a),digest(b)])
  return crypto.subtle.timingSafeEqual(left,right)
}

export async function admin(request,env){
  const url=new URL(request.url)
  if(request.method==='GET'){
    const asset=await env.ASSETS.fetch(new URL('/dashboard',url))
    return new Response(asset.body,{status:asset.status,headers:{
      'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
      'Content-Security-Policy':"default-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'",
      'Referrer-Policy':'no-referrer'
    }})
  }
  if(request.method!=='POST'||request.headers.get('Origin')!==url.origin||
    request.headers.get('Content-Type')!=='application/json')return fail('요청을 확인하세요.',403)
  if(Number(request.headers.get('Content-Length'))>8192)return fail('요청이 너무 큽니다.',413)
  const data=await request.json().catch(()=>null)
  if(!data||typeof data.login!=='string'||typeof data.password!=='string'||!data.login||!data.password)return fail('아이디와 비밀번호를 입력하세요.',401)
  const db=env.DB||env.gohaasa
  try{
    const ip=request.headers.get('CF-Connecting-IP')||'local'
    const bucket=Math.floor(Date.now()/300000)
    await db.prepare('CREATE TABLE IF NOT EXISTS go_admin_limits(ip TEXT PRIMARY KEY, bucket INTEGER, attempts INTEGER)').run()
    const limit=await db.prepare('SELECT attempts FROM go_admin_limits WHERE ip=? AND bucket=?').bind(ip,bucket).first()
    if(limit?.attempts>=8)return fail('로그인 시도가 너무 많습니다. 5분 후 다시 시도하세요.',429)
    // Prefer an explicit id column. D1 also exposes SQLite's implicit rowid.
    const hasId=await db.prepare("SELECT 1 FROM pragma_table_info('admin') WHERE lower(name)='id'").first()
    const account=await db.prepare(hasId?
      'SELECT admin_id,admin_pw FROM admin WHERE id=1':
      'SELECT admin_id,admin_pw FROM admin WHERE rowid=1').first()
    const checks=await Promise.all([equals(data.login,String(account?.admin_id)),equals(data.password,String(account?.admin_pw))])
    if(!account?.admin_id||!account?.admin_pw||!checks.every(Boolean)){
      await db.prepare(`INSERT INTO go_admin_limits VALUES(?,?,1) ON CONFLICT(ip) DO UPDATE SET
        attempts=CASE WHEN bucket=excluded.bucket THEN attempts+1 ELSE 1 END,bucket=excluded.bucket`).bind(ip,bucket).run()
      return fail('관리자 아이디 또는 비밀번호가 일치하지 않아요.',401)
    }
    if(limit)await db.prepare('DELETE FROM go_admin_limits WHERE ip=?').bind(ip).run()
    if(data.action==='login')return reply({today:dayOf(Date.now())})
    return await controls(db,data)
  }catch{
    return fail('D1 관리자 설정 또는 데이터베이스 연결을 확인하세요.',503)
  }
}
