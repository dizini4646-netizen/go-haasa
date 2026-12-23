// Bits 0–4 track permanent upgrades, 5–9 track first use of repeatable skills.
export const skills=Array.from({length:10},(_,i)=>({
  cost:(i+1)*100,
  bonus:i%2===0?(i/2+1)*100:0,
  flag:1<<((i%2===0?5:0)+Math.floor(i/2))
}))
export const power=flags=>1+skills.filter(s=>!s.bonus&&(flags&s.flag)).length
export const purchased=flags=>skills.map(s=>Boolean(flags&s.flag))
export const dayOf=t=>new Date(t+32400000).toISOString().slice(0,10)

export function calculate(player,last,post,match,raw,now){
  const day=dayOf(now)
  const skill=post && skills[match[2]]
  const sign=post?Number(match[1]):null
  let message='',expired=false
  const changes=new Map()
  function add(date,amount,stamp){
    const entry=changes.get(date)||{amount:0,last:0}
    entry.amount+=amount
    entry.last=Math.max(entry.last,stamp)
    player.total+=amount
    changes.set(date,entry)
  }
  const ticks=post && raw ? raw.split(',').map(Number) : []
  if(ticks.length>60||ticks.some(t=>!Number.isSafeInteger(t)))return null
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
  return {changes,last,sign,bought,message,expired}
}
