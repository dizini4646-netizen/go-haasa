import {skills,power,purchased,calculate} from '/game.mjs'
const $=id=>document.getElementById(id)
const names='물병 쌍둥이 천칭 사수 양 사자 염소 황소 처녀 게 전갈 물고기'.split(' ').map(s=>s+'자리')
let auth,player,loadedId,before,loadedDay,timer,idle
const mine=localStorage.getItem('star.visitor')||crypto.randomUUID()
localStorage.setItem('star.visitor',mine)
const notify=text=>{
  clearTimeout(timer)
  $('notice').textContent=text
  timer=setTimeout(()=>$('notice').textContent='',5000)
}
function logout(){
  auth=null
  $('pw').value=''
  location.reload()
}
$('logout').onclick=logout
function bind(id,fn){
  $(id).onclick=async()=>{
    try{await fn()}catch(e){notify(e.message)}
  }
}
async function call(action,params={}){
  const r=await fetch('/rhksflwkdydvpdlwl',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({...auth,action,...params}),signal:AbortSignal.timeout(12000)})
  if(!r.headers.get('Content-Type')?.includes('application/json'))throw Error('관리 API에 연결할 수 없습니다.')
  const out=await r.json()
  if(!r.ok){
    if(r.status===401&&action!=='login')logout()
    throw Error(out.error)
  }
  clearTimeout(idle)
  idle=setTimeout(logout,15*60*1000)
  return out
}
window.addEventListener('pageshow',e=>{if(e.persisted)logout()})
$('login').onsubmit=async e=>{
  e.preventDefault()
  auth={login:$('user').value,password:$('pw').value}
  try{
    const {today}=await call('login')
    notify('')
    $('pw').value=''
    $('login').hidden=true
    $('logout').hidden=$('panel').hidden=false
    $('date').value=$('date').max=today
    $('visitor').value=mine
    await load()
  }catch(e){if(!$('login').hidden)auth=null;notify(e.message)}
}
function tab(history){
  $('profile').hidden=history
  $('history').hidden=!history
  $('profileTab').classList.toggle('on',!history)
  $('historyTab').classList.toggle('on',history)
}
bind('profileTab',()=>tab(false))
bind('historyTab',async()=>{tab(true);if(!loadedDay)await readDay()})
names.forEach(name=>$('pick').add(new Option(name+' · 순위 화면',name)))
$('pick').value=JSON.parse(localStorage.getItem('star.pick')||'{}').name||''
bind('apply',async()=>{
  await call('login')
  const name=$('pick').value
  if(name)localStorage.setItem('star.pick',JSON.stringify({name}))
  else localStorage.removeItem('star.pick')
  notify('첫 화면을 적용했습니다. 게임 열기로 확인하세요.')
})
const checks=skills.map((s,i)=>{
  const label=document.createElement('label')
  const input=document.createElement('input')
  input.type='checkbox'
  input.onchange=preview
  const title=s.cost+' P · '+(s.bonus?'즉시 +'+s.bonus+'회':'클릭당 +1회')
  label.append(input,title)
  $('skills').append(label)
  $('testSkill').add(new Option(title,i))
  return input
})
const flags=()=>checks.reduce((f,c,i)=>f|(c.checked?skills[i].flag:0),0)
function preview(){
  const f=flags()
  const n=purchased(f).slice(0,4).filter(Boolean).length
  $('preview').textContent='클릭당 '+power(f)+'회 · '+(n===4?'추가 스킬 열림':'추가 스킬 잠금 ('+n+'/4)')
}
function render(p){
  $('points').value=p.points
  $('total').value=p.total
  purchased(p.upgrades).forEach((v,i)=>checks[i].checked=v)
  $('result').textContent=''
  preview()
}
function num(input){
  if(!input.value||!Number.isSafeInteger(+input.value)||+input.value<0||+input.value>999999999999)
    throw Error('0 이상 12자리 이하의 정수를 입력하세요.')
  return Number(input.value)
}
function draft(){return {points:num($('points')),total:num($('total')),upgrades:flags()}}
async function load(){
  const id=$('visitor').value.trim()
  $('editor').hidden=true
  const data=await call('player',{id})
  if(id!==$('visitor').value.trim())return
  loadedId=id
  player=data
  render(player)
  $('editor').hidden=false
}
$('visitor').oninput=()=>$('editor').hidden=true
bind('mine',()=>{$('visitor').value=mine;return load()})
bind('load',load)
bind('reset',()=>render(player))
bind('give',()=>$('points').value=num($('points'))+1000)
for(const [id,n] of [['basic',4],['all',10],['none',0]])bind(id,()=>{
  checks.forEach((c,i)=>c.checked=i<n)
  preview()
})
function simulate(index){
  const p=draft()
  const result=calculate(p,0,true,['',0,index],undefined,Date.now())
  render(p)
  $('result').textContent=result.message||'응원 +'+power(p.upgrades)+'회 · 1 P 적립'
}
bind('simulate',()=>simulate())
bind('buy',()=>simulate($('testSkill').value))
bind('save',async()=>{
  const id=loadedId
  const next=draft()
  if(!confirm(id+' 사용자의 포인트, 누적 응원, 스킬을 저장할까요?'))return
  const data=await call('savePlayer',{id,...next,revision:player.revision})
  if(id===loadedId){player=data;render(player)}
  notify('사용자 기록을 저장했습니다.')
})
const fields=names.map(name=>{
  const label=document.createElement('span')
  label.textContent=name
  $('table').append(label)
  return ['인원','횟수'].map(kind=>{
    const input=document.createElement('input')
    input.type='number'
    input.min=0
    input.setAttribute('aria-label',name+' '+kind)
    $('table').append(input)
    return input
  })
})
function fill(rows){
  fields.forEach(pair=>pair.forEach(input=>input.value=0))
  for(const [i,people,clicks] of rows){
    fields[i][0].value=people
    fields[i][1].value=clicks
  }
}
async function readDay(){
  const day=$('date').value
  $('dayEditor').hidden=true
  const result=await call('day',{day})
  if(day!==$('date').value)return
  loadedDay=day
  before=result.rows
  fill(before)
  $('dayEditor').hidden=false
}
$('date').onchange=()=>$('dayEditor').hidden=true
bind('readDay',readDay)
bind('clear',()=>fill([]))
bind('undo',()=>fill(before))
bind('writeDay',async()=>{
  const day=loadedDay
  const rows=fields.map(([a,b],i)=>[i,num(a),num(b)]).filter(r=>r[1]||r[2])
  if(!confirm(day+' 전체 공개 순위를 변경할까요?'+(rows.length?'':' 이 날짜의 집계가 삭제됩니다.')))return
  const data=await call('saveDay',{day,rows,before})
  if(day===loadedDay){before=data.rows;fill(before)}
  notify('전체 순위를 저장했습니다.')
})
