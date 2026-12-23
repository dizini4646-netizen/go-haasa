import {calculate,power,purchased,dayOf} from './game.mjs'

const schema=[
  `CREATE TABLE IF NOT EXISTS go_players(
    visitor TEXT PRIMARY KEY, total INTEGER NOT NULL, points INTEGER NOT NULL CHECK(points>=0),
    upgrades INTEGER NOT NULL, last INTEGER NOT NULL, revision TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS go_cheers(
    day TEXT, sign INTEGER, visitor TEXT, clicks INTEGER NOT NULL,
    PRIMARY KEY(day,sign,visitor))`,
  `CREATE TABLE IF NOT EXISTS go_ranks(
    day TEXT, sign INTEGER, people INTEGER NOT NULL, clicks INTEGER NOT NULL,
    PRIMARY KEY(day,sign))`
]
let ready
export async function setup(db){
  if(!ready)ready=db.batch(schema.map(sql=>db.prepare(sql))).catch(err=>{ready=null;throw err})
  await ready
}
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})

export async function api(request,env){
  const path=new URL(request.url).pathname
  const db=env.DB||env.gohaasa
  if(!db?.prepare)return json({error:'D1_BINDING_MISSING'},503)
  const now=Date.now(),day=dayOf(now)
  const month=path.match(/^\/archive\/(\d{4}-(?:0[1-9]|1[0-2]))$/)?.[1]
  const match=path.match(/^\/cheer\/(\d|1[01])(?:\/skill\/(\d))?$/)
  const post=match && request.method==='POST' && request.headers.get('X-Star')==='1'
  if(!post && !(request.method==='GET' && (month||path==='/ranking')))return json({error:'Unknown route'},404)
  await setup(db)
  const sql=(query,...values)=>db.prepare(query).bind(...values)
  if(month){
    const {results}=await sql('SELECT * FROM go_ranks WHERE day BETWEEN ? AND ? AND day<=?',month+'-01',month+'-31',day).all()
    return json({today:day,rows:results})
  }
  const id=request.headers.get('X-Visitor')||''
  if((post||id)&&!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id))return json({error:'Invalid visitor'},400)
  const ranks=()=>sql('SELECT sign,people,clicks FROM go_ranks WHERE day=?',day)
  for(let attempt=0;attempt<3;attempt++){
    const profile=sql('SELECT * FROM go_players WHERE visitor=?',id)
    const [account,ranking]=await db.batch(post?[profile]:[profile,ranks()])
    const old=account.results[0]
    const player={total:old?.total||0,points:old?.points||0,upgrades:old?.upgrades||0}
    const result=calculate(player,old?.last||0,post,match,request.headers.get('X-Clicks')??undefined,now)
    if(!result)return json({error:'Invalid clicks'},400)
    const {changes,last,sign,bought,message,expired}=result
    let rows=ranking?.results
    if(changes.size||bought){
      // D1 executes the batch atomically. Only the winning revision can update scores.
      const rev=crypto.randomUUID()
      const guard='EXISTS(SELECT 1 FROM go_players WHERE visitor=? AND revision=?)'
      const writes=[sql(`INSERT INTO go_players(visitor,total,points,upgrades,last,revision)
        VALUES(?,?,?,?,?,?) ON CONFLICT(visitor) DO UPDATE SET total=excluded.total,
        points=excluded.points,upgrades=excluded.upgrades,last=excluded.last,revision=excluded.revision
        WHERE go_players.revision=? RETURNING revision`,
        id,player.total,player.points,player.upgrades,last,rev,old?.revision??null)]
      for(const [date,{amount}] of changes){
        writes.push(sql(`INSERT INTO go_ranks(day,sign,people,clicks)
          SELECT ?,?,NOT EXISTS(SELECT 1 FROM go_cheers WHERE day=? AND sign=? AND visitor=?),?
          WHERE ${guard} ON CONFLICT(day,sign) DO UPDATE SET
          people=people+excluded.people, clicks=clicks+excluded.clicks`,
          date,sign,date,sign,id,amount,id,rev))
        writes.push(sql(`INSERT INTO go_cheers(day,sign,visitor,clicks)
          SELECT ?,?,?,? WHERE ${guard} ON CONFLICT(day,sign,visitor)
          DO UPDATE SET clicks=clicks+excluded.clicks`,date,sign,id,amount,id,rev))
      }
      const batch=await db.batch([...writes,ranks()])
      if(!batch[0].results.length)continue
      rows=batch.at(-1).results
    }
    rows??=(await ranks().all()).results
    return json({day,rows,now,last,expired,player,purchased:purchased(player.upgrades),message,power:power(player.upgrades)})
  }
  return json({error:'Retry later'},409)
}
