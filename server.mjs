import http from 'node:http'
import fs from 'node:fs'
import {randomUUID} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'

const db=new DatabaseSync(process.env.STAR_DB||'stars.db')
db.exec(`CREATE TABLE IF NOT EXISTS cheers(
 day TEXT, visitor TEXT, sign INTEGER, clicks INTEGER, last INTEGER,
 PRIMARY KEY(day,visitor,sign));
 CREATE INDEX IF NOT EXISTS byVisitor ON cheers(visitor,last)`)
db.exec(`CREATE TABLE IF NOT EXISTS players(
 visitor TEXT PRIMARY KEY, total INTEGER, points INTEGER CHECK(points>=0), upgrades INTEGER DEFAULT 0);
 INSERT OR IGNORE INTO players(visitor,total,points)
 SELECT visitor,sum(clicks),sum(clicks) FROM cheers GROUP BY visitor`)
const profile=db.prepare('SELECT total,points,upgrades FROM players WHERE visitor=?')
const save=db.prepare('INSERT OR REPLACE INTO players VALUES(?,?,?,?)')
// Bits 0–4 track permanent upgrades, 5–9 track first use of repeatable skills.
const skills=Array.from({length:10},(_,i)=>({
  cost:(i+1)*100,
  bonus:i%2===0?(i/2+1)*100:0,
  flag:1<<((i%2===0?5:0)+Math.floor(i/2))
}))
const power=flags=>1+skills.filter(s=>!s.bonus&&(flags&s.flag)).length
const purchased=flags=>skills.map(s=>Boolean(flags&s.flag))
const latest=db.prepare('SELECT max(last) AS stamp FROM cheers WHERE visitor=?')
const vote=db.prepare(`INSERT INTO cheers VALUES(?,?,?,?,?)
 ON CONFLICT(day,visitor,sign) DO UPDATE SET clicks=clicks+excluded.clicks,last=max(last,excluded.last)`)
const totals=db.prepare('SELECT sign,count(*) AS people,sum(clicks) AS clicks FROM cheers WHERE day=? GROUP BY sign')
const exists=db.prepare('SELECT 1 FROM cheers WHERE day=? AND visitor=? AND sign=?')
let cache
http.createServer((req,res)=>{
  res.setHeader('Cache-Control','no-store')
  if(req.url.split('?')[0]==='/' && req.method==='GET'){
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'})
    return fs.createReadStream('index.html').pipe(res)
  }
  if(req.method==='GET' && req.url==='/winner.jpg'){
    res.setHeader('Content-Type','image/jpeg')
    return fs.createReadStream('winner.jpg').pipe(res)
  }
  const archive=req.url.match(/^\/archive\/(\d{4}-\d{2})$/)
  if(archive && req.method==='GET'){
    const month=archive[1]
    const today=new Date(Date.now()+32400000).toISOString().slice(0,10)
    const rows=db.prepare(`SELECT day,sign,count(*) AS people,sum(clicks) AS clicks
      FROM cheers WHERE day BETWEEN ? AND ? AND day<=? GROUP BY day,sign`)
      .all(month+'-01',month+'-31',today)
    res.setHeader('Content-Type','application/json')
    return res.end(JSON.stringify({today,rows}))
  }
  const match=req.url.match(/^\/cheer\/(\d|1[01])(?:\/skill\/([0-9]))?$/)
  const post=match && req.method==='POST' && req.headers['x-star']==='1'
  if(!post && !(req.url==='/ranking' && req.method==='GET'))return res.writeHead(404).end()
  let id=req.headers.cookie?.match(/(?:^|; *)starID=([a-f0-9-]{36})(?:;|$)/)?.[1]
  // Embedded previews may block cookies. Reuse the browser's stable UUID.
  const fallback=req.headers['x-visitor']
  if(!id && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(fallback)) id=fallback
  if(!id){
    id=randomUUID()
    res.setHeader('Set-Cookie','starID='+id+'; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000')
    if(post)return res.writeHead(403).end()
  }
  const now=Date.now()
  const dayOf=t=>new Date(t+32400000).toISOString().slice(0,10)
  const day=dayOf(now)
  const player=profile.get(id)||{total:0,points:0,upgrades:0}
  const skill=post && skills[match[2]]
  const sign=post?Number(match[1]):null
  let last=latest.get(id).stamp||0
  let message='',expired=false
  const changes=new Map()
  function add(date,amount,stamp){
    const entry=changes.get(date)||{amount:0,last:0}
    entry.amount+=amount
    entry.last=Math.max(entry.last,stamp)
    player.total+=amount
    changes.set(date,entry)
  }
  const raw=req.headers['x-clicks']
  const ticks=post && raw ? raw.split(',').map(Number) : []
  if(ticks.length>60||ticks.some(t=>!Number.isSafeInteger(t)))return res.writeHead(400).end()
  if(post && !skill && raw===undefined)ticks.push(now)
  for(const t of ticks){
    if(t<now-60000){expired=true;continue}
    if(t>now+250||t-last<1000)continue
    last=t
    add(dayOf(t),power(player.upgrades),t)
    player.points++
  }
  let bought=false
  if(skill){
    if(Number(match[2])>=4&&!purchased(player.upgrades).slice(0,4).every(Boolean))message='기본 스킬 4개를 먼저 구매해 주세요.'
    else if(!skill.bonus && (player.upgrades & skill.flag))message='이미 적용한 스킬이에요.'
    else if(player.points<skill.cost)message='포인트가 부족해요.'
    else{
      bought=true
      player.points-=skill.cost
      player.upgrades|=skill.flag
      if(skill.bonus)add(day,skill.bonus,0)
      message=skill.bonus?'응원 '+skill.bonus+'회를 더했어요.':'이제 한 번에 '+power(player.upgrades)+'회씩 응원해요.'
    }
  }
  if(cache?.day!==day)cache={day,rows:totals.all(day)}
  if(changes.size||bought){
    let first=false
    try{
      db.exec('BEGIN IMMEDIATE')
      if(changes.has(day))first=!exists.get(day,id,sign)
      for(const [date,entry] of changes)vote.run(date,id,sign,entry.amount,entry.last)
      save.run(id,player.total,player.points,player.upgrades)
      db.exec('COMMIT')
    }catch(error){
      if(db.isTransaction)db.exec('ROLLBACK')
      return res.writeHead(500).end()
    }
    if(changes.has(day)){
      let row=cache.rows.find(r=>r.sign===sign)
      if(!row){row={sign,people:0,clicks:0};cache.rows.push(row)}
      row.people+=Number(first)
      row.clicks+=changes.get(day).amount
    }
  }
  res.setHeader('Content-Type','application/json')
  res.end(JSON.stringify({...cache,now,last,expired,player,purchased:purchased(player.upgrades),message,power:power(player.upgrades)}))
}).listen(+(process.env.PORT||3000),'0.0.0.0')
