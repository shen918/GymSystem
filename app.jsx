const {useState:state,useEffect:effect}=React;
const roles=['','会员','教练','管理员'],status=['','已预约','已取消','已完成','缺席'];
const money=x=>'¥'+(x/100).toFixed(2), date=x=>x?.slice(0,10)||'—',time=x=>x?.slice(11,16)||'—',fmt=x=>x?date(x)+' '+time(x):'—';
const when=s=>fmt(s.start_at)+' – '+time(s.end_at);
const field=(key,title,type='text',val='',opts={})=>({key,title,type,val,...opts})
const select=(key,title,items,val='')=>field(key,title,items,val)
const names=rows=>rows.filter(r=>r.enabled).map(r=>[r.id,r.name])
// GitHub Pages is hosted separately from the Render API; override this value in index.html.
const API_BASE_URL=(globalThis.GYM_API_BASE_URL||'https://gym-system-api.onrender.com/api').replace(/\/+$/,'')
async function api(path,data){
 const r=await fetch(API_BASE_URL+'/'+path,data===undefined?{credentials:'include'}:{method:'POST',headers:{'Content-Type':'application/json'},credentials:'include',body:JSON.stringify(data)})
 const body=await r.json().catch(()=>({}))
 if(!r.ok){let e=Error(typeof body.detail==='string'?body.detail:'请求失败，请核对输入或检查服务');e.status=r.status;throw e}
 return body
}
function Brand(){return <div className="brand"><svg width="34" height="30" viewBox="0 0 38 32" aria-hidden="true"><g stroke="currentColor" strokeWidth="3.6" strokeLinecap="round"><path d="M2 16h34M5 10v12M10 5v22M28 5v22M33 10v12"/></g></svg>健身俱乐部管理系统</div>}
function Table({cols,rows,empty='暂无记录'}){
 return <div className="table"><table><thead><tr>{cols.split('|').map((x,i)=><th key={i}>{x}</th>)}</tr></thead><tbody>{rows.length?rows.map((r,i)=><tr key={i}>{r.map((v,k)=><td key={k}>{v??'—'}</td>)}</tr>):<tr><td colSpan="20" className="blank">{empty}</td></tr>}</tbody></table></div>
}
function Stats({items}){return <div className="stats">{items.map(([t,x])=><div key={t}><span className="sub">{t}</span><strong>{x}</strong></div>)}</div>}
function Input({f}){
 const {key,title,type,val,optional,...rest}=f
 const props={name:key,defaultValue:val,required:!optional,...rest}
 return <label>{title}{Array.isArray(type)?<select {...props}><option value="">{optional?'不关联':'请选择'}</option>{type.map(([k,t])=><option value={k} key={k}>{t}</option>)}</select>:type==='textarea'?<textarea rows={3} {...props}/>:<input type={type} {...props}/>}</label>
}
function Dialog({modal,close,busy}){
 const submit=e=>{e.preventDefault();modal.action(Object.fromEntries(new FormData(e.currentTarget)))}
 return <div className="overlay"><form className="dialog" role="dialog" onSubmit={submit}><h2>{modal.title}</h2>{modal.text&&<p>{modal.text}</p>}{modal.fields?.map(f=><Input f={f} key={f.key}/>)}<div className="actions"><button type="button" onClick={close}>返回</button><button className="primary" disabled={busy}>{modal.ok||'确认保存'}</button></div></form></div>
}
function Filter({title,value,set,items,all='全部'}){
 return <label>{title}<select value={value} onChange={e=>set(e.target.value)}>{all&&<option value="">{all}</option>}{items.map(([k,t])=><option key={k} value={k}>{t}</option>)}</select></label>
}
function Login({run,busy}){
 const [reg,set]=state(false)
 function go(e){e.preventDefault();const d=Object.fromEntries(new FormData(e.currentTarget));run(async()=>{if(reg)await api('register',d);await api('login',d)})}
 return <section className="cover"><Brand/><form onSubmit={go}><div className="row"><h1>{reg?'会员注册':'用户登录'}</h1><button type="button" className="link" onClick={()=>set(!reg)}>{reg?'返回登录':'注册会员'}</button></div>
 {reg&&<label>姓名<input name="name" required maxLength={32}/></label>}
 <label>账号<input required name="login" placeholder={reg?'3至32位字母、数字或下划线':'请输入账号'} autoComplete="username"/></label>
 <label>密码<input name="password" required type="password" placeholder={reg?'至少8位':'请输入密码'} autoComplete={reg?'new-password':'current-password'}/></label>
 <button disabled={busy} className="primary">{reg?'注册并登录':'登录'}</button><small>登录后按账号身份进入对应页面。</small></form>
 <div className="sub">课程演示账号　会员 member　教练 coach　管理员 admin<br/>初始密码　Gym12345</div></section>
}
function Plans({s,ask}){
 const card=s.cards[0],valid=card&&card.end_at>s.time
 function order(p){const no=crypto.randomUUID();ask('确认模拟缴费','pay',{plan_id:p.id,amount:p.price,order_no:no},p.name+'　'+money(p.price)+'\n'+(valid?'从当前卡到期时间开始续期。':'本次付款后立即生效。')+'不会发生真实扣款。','确认缴费')}
 return <><div className="panel"><h3>{valid?'当前会员卡有效':'当前无有效会员卡'}</h3>{card&&<p>最近一次购买　{card.plan}　有效期至 {fmt(card.end_at)}</p>}<span className="sub">卡内包含团课及私教。续费天数按原有效期顺延。</span></div>
 <h2>选择卡种</h2><div className="grid">{s.plans.map(p=><div key={p.id} className="panel"><h3>{p.name}</h3><div className="price">{money(p.price)}</div><p className="sub">有效期 {p.days} 天</p><button className="primary" onClick={()=>order(p)}>{valid?'续费':'办理会员卡'}</button></div>)}</div><Payments s={s}/></>
}
function Payments({s}){
 return <><h2>缴费记录</h2><Table cols="缴费时间|会员|卡种|金额|到期时间|订单号" rows={s.payments.map(x=>[fmt(x.paid_at),x.member,x.plan,money(x.amount),fmt(x.end_at),x.order_no])}/></>
}
function Slots({s,ask,post,go,open}){
 const [day,setDay]=state(''),[project,setProject]=state(''),[coach,setCoach]=state(''),[kind,setKind]=state('')
 const r=s.user.role,member=r===1,admin=r===3,today=date(s.time)
 const items=k=>[...new Set(s.slots.map(x=>x[k]))].map(n=>[n,n])
 const list=s.slots.filter(x=>(!day||date(x.start_at)===day)&&(!project||x.project===project)&&(!coach||x.coach===coach)&&(!kind||x.kind==kind))
 const until=s.cards?.[0]?.end_at,checked=s.checkins?.find(x=>x.biz_date===today)
 const book=x=>s.bookings.find(b=>b.session_id===x.id&&b.status===1)
 function action(x){
  if(admin)return x.enabled&&x.start_at>s.time?<button onClick={()=>ask('撤下场次','manage/slots',{id:x.id,toggle:true},x.project+'　'+when(x))}>撤下</button>:x.enabled?'已开课':'已撤下'
  if(!member)return <button onClick={()=>go('学员预约',x.id)}>查看名单</button>
  if(x.start_at<=s.time)return '已开课'
  if(book(x))return <button onClick={()=>ask('取消预约','cancel',{id:book(x).id},x.project+'　'+when(x),'确定取消')}>取消预约</button>
  return <button className="primary" disabled={!x.remaining} onClick={()=>ask('确认预约','bookings',{session_id:x.id},x.project+'　'+x.coach+'教练\n'+when(x)+'　'+x.room,'提交预约')}>{x.remaining?(x.kind===1?'预约团课':'预约私教'):'已满'}</button>
 }
 return <>{member&&<div className="panel row"><div><h3>{until&&until>s.time?'会员卡有效至 '+fmt(until):'请先办理会员卡'}</h3><span className="sub">{checked?'今日打卡时间 '+time(checked.check_time):'到店后请打卡，每天记录一次。'}</span></div><div className="actions"><button onClick={()=>go('会员卡')}>办卡与续费</button><button disabled={!!checked} className="primary" onClick={()=>post('checkins',{})}>{checked?'今日已打卡':'到店打卡'}</button></div></div>}
 {admin&&<button className="primary" onClick={open}>新增场次</button>}
 <div className="filters"><label>上课日期<input type="date" value={day} onChange={e=>setDay(e.target.value)}/></label>
 <Filter title="课程类型" value={kind} set={setKind} items={[[1,'团课'],[2,'私教']]}/>
 <Filter title="健身项目" value={project} set={setProject} items={items('project')}/>
 {r!==2&&<Filter title="教练" value={coach} set={setCoach} items={items('coach')}/>}
 <button onClick={()=>{setDay('');setCoach('');setKind('');setProject('')}}>重置</button></div>
 <Table cols="上课时间|项目|类型|教练|场地|余位 / 容量|操作" empty="没有符合条件的场次" rows={list.map(x=>[when(x),x.project,x.kind===1?'团课':'私教',x.coach,x.room,x.remaining+' / '+x.capacity,action(x)])}/></>
}
function Bookings({s,ask,form,slot}){
 const [which,set]=state(slot||''),[st,setSt]=state(''),[day,setDay]=state('')
 const r=s.user.role
 const list=s.bookings.filter(b=>(!which||which==b.session_id)&&(!st||b.status==st)&&(!day||date(b.start_at)===day))
 function buttons(b){
  if(b.status!==1)return b.note||'—'
  if(r===1&&b.start_at>s.time)return <button onClick={()=>ask('取消预约','cancel',{id:b.id},when(b)+' '+b.project,'确定取消')}>取消预约</button>
  if(r!==2)return '—'
  if(b.end_at>s.time)return '下课后登记'
  return <div className="actions"><button disabled={!b.check_time} onClick={()=>form('登记指导记录','training',[field('start_at','实际开始','datetime-local',b.start_at),field('end_at','实际结束','datetime-local',b.end_at),field('note','训练内容','textarea','',{maxLength:200})],{id:b.id},b.member+'　'+b.project)}>登记指导</button><button onClick={()=>ask('确认缺席','training',{id:b.id,absent:true},b.member+'　'+when(b),'登记缺席')}>缺席</button></div>
 }
 return <><div className="filters"><label>上课日期<input type="date" value={day} onChange={e=>setDay(e.target.value)}/></label><Filter title="预约状态" value={st} set={setSt} items={status.slice(1).map((v,i)=>[i+1,v])}/>{r===2&&<Filter title="指定场次" value={which} set={set} items={s.slots.map(x=>[x.id,fmt(x.start_at)+' '+x.project])}/>}<button onClick={()=>{set('');setSt('');setDay('')}}>重置</button></div>
 <Table cols="上课时间|项目|会员|教练|打卡|状态|操作 / 训练内容" rows={list.map(b=>[when(b),b.project,b.member,b.coach,time(b.check_time),status[b.status],buttons(b)])}/></>
}
const configs={
 '人员管理':['accounts','人员','账号|姓名|身份|卡到期时间',x=>[x.login,x.name,roles[x.role],x.role===1?fmt(x.expiry):'—']],
 '卡种管理':['plans','卡种','卡种|有效天数|金额',x=>[x.name,x.days,money(x.price)]],
 '项目管理':['projects','项目','名称|课程类型',x=>[x.name,x.kind===1?'团课':'私教']],
 '场地管理':['rooms','场地','名称|人数上限',x=>[x.name,x.capacity]],
 '器械管理':['equipment','器械','资产编号|名称|所属场地',(x,s)=>[x.asset_no,x.name,s.rooms.find(r=>r.id===x.room_id)?.name]]
}
const num={min:1,max:999},cash={min:0.01,max:999999,step:'0.01'}
function Manage({s,page,form,post,ask}){
 const [search,set]=state('')
 const [k,n,cols,cells]=configs[page]
 function edit(x={}){
  const fs=[field('name',k==='accounts'?'姓名':'名称','text',x.name,{maxLength:32})]
  if(k==='accounts'&&!x.id)fs.push(select('role','身份',[[1,'会员'],[2,'教练']]),field('login','登录账号'),field('password','初始密码（至少8位）','password'))
  if(k==='rooms')fs.push(field('capacity','容纳人数','number',x.capacity,num))
  if(k==='equipment')fs.push(field('asset_no','资产编号','text',x.asset_no),select('room_id','所属场地',names(s.rooms),x.room_id))
  if(k==='plans')fs.push(field('days','有效天数','number',x.days,{min:1,max:3650}),field('price','售价（元）','number',x.price?x.price/100:'',cash))
  if(k==='projects'&&!x.id)fs.push(select('kind','课程类型',[[1,'团课'],[2,'私教']]))
  form((x.id?'编辑':'新增')+n,'manage/'+k,fs,{id:x.id})
 }
 return <><div className="filters"><label>关键字<input value={search} placeholder={'搜索'+n} onChange={e=>set(e.target.value)}/></label><button className="primary" onClick={()=>edit()}>新增{n}</button></div>
 <Table cols={cols+'|状态|操作'} rows={s[k].filter(x=>cells(x,s).join(' ').toLowerCase().includes(search.toLowerCase())).map(x=>{
 const on=x.enabled??x.status
 return [...cells(x,s),on?'正常':k==='equipment'?'维护中':'停用',x.role===3?'—':<div className="actions"><button onClick={()=>edit(x)}>编辑</button><button onClick={()=>ask((on?'停用':'启用')+n,'manage/'+k,{id:x.id,toggle:true},x.name)}>{on?'停用':'启用'}</button></div>]
 })}/></>
}
function Finance({s,form}){
 return <><button className="primary" onClick={()=>form('登记支出','expense',[field('reason','支出用途'),field('amount','金额（元）','number','',cash),{...select('asset_id','维修器械（选填）',s.equipment.map(x=>[x.id,x.asset_no+' '+x.name])),optional:true}])}>登记支出</button><Payments s={s}/><h2>支出记录</h2><Table cols="时间|用途|器械编号|金额|经办人" rows={s.expenses.map(x=>[fmt(x.spent_at),x.reason,x.asset_no,money(x.amount),x.operator])}/></>
}
function Reports({s,notify}){
 const today=date(s.time),[start,setA]=state(new Date(Date.parse(today)-6*86400000).toISOString().slice(0,10)),[end,setB]=state(today),[period,setP]=state('day'),[data,setData]=state(null)
 effect(()=>{let live=true;setData(null);if(start&&end){api('reports?start='+start+'&end='+end+'&period='+period).then(d=>{if(live)setData(d)}).catch(e=>{if(live)notify(e.message)})}return()=>{live=false}},[start,end,period,s])
 const total=k=>data.items.reduce((n,x)=>n+x[k],0)
 return <><div className="filters"><label>开始日期<input type="date" value={start} onChange={e=>setA(e.target.value)}/></label><label>结束日期<input type="date" value={end} onChange={e=>setB(e.target.value)}/></label><Filter title="汇总方式" value={period} set={setP} items={[['day','按日'],['week','按周'],['month','按月']]} all=""/><button onClick={()=>{setA(today);setB(today);setP('day')}}>今日</button><button onClick={()=>{setA(today.slice(0,7)+'-01');setB(today)}}>本月</button></div>
 {data&&<><Stats items={[['缴费收入',money(total('income'))],['累计支出',money(total('expense'))],['净收支',money(total('net'))],['到店人次',total('visits')],['指导人次',total('trained')]]}/>
 <Table cols="日期|收入|支出|净收支|到店人次|指导人次" rows={data.items.map(x=>[x.label,money(x.income),money(x.expense),money(x.net),x.visits,x.trained])}/>
 <h2>教练指导情况</h2><Table cols="教练|账号|授课节数|学员人数|指导人次" rows={data.coaches.map(x=>[x.name,x.login,x.classes,x.members,x.trained])}/></>}</>
}
function AIHub({s,go,notify}){
 const [active,setActive]=state('chat'),[messages,setMessages]=state([{role:'assistant',content:'你好，我是你的 AI 健身助手。你可以咨询会员卡、课程预约、教练安排和打卡规则。涉及伤病或退款的问题，我会为你转接前台。'}]),[text,setText]=state(''),[sending,setSending]=state(false),[profile,setProfile]=state(s.ai_profile||null),[recommendations,setRecommendations]=state({courses:[],coaches:[]}),[loading,setLoading]=state(true),[editing,setEditing]=state(false),[saving,setSaving]=state(false),[error,setError]=state('')
 const profileData=profile||s.ai_profile||{},courses=recommendations.courses||[],coaches=recommendations.coaches||[]
 async function load(){setLoading(true);setError('');try{const [p,r]=await Promise.all([api('ai/profile'),api('ai/recommendations?limit=5')]);setProfile(p);setRecommendations(r)}catch(e){setError(e.message);notify(e.message)}finally{setLoading(false)}}
 effect(()=>{load()},[])
 effect(()=>{if(s.ai_profile)setProfile(s.ai_profile)},[s.ai_profile])
 async function send(e){e.preventDefault();const q=text.trim();if(!q||sending)return;setMessages(x=>[...x,{role:'user',content:q}]);setText('');setSending(true);try{const d=await api('ai/chat',{message:q});const answer=d.answer||d.reply||'暂时没有可用答复。';setMessages(x=>[...x,{role:'assistant',content:answer,meta:d.transferred?'已转人工':('置信度 '+Math.round((d.confidence||0)*100)+'%')}])}catch(e){setMessages(x=>[...x,{role:'assistant',content:'连接智能客服失败：'+e.message}])}finally{setSending(false)}}
 async function save(e){e.preventDefault();if(saving)return;setSaving(true);setError('');try{const d=Object.fromEntries(new FormData(e.currentTarget));const p=await api('ai/profile',d);setProfile(p);setEditing(false);const r=await api('ai/recommendations?limit=5');setRecommendations(r);notify('健身画像已更新，推荐结果已刷新')}catch(e){setError(e.message);notify(e.message)}finally{setSaving(false)}}
 const quick=['我想预约明天晚上的课程','怎么取消课程预约？','会员卡可以续费吗？']
 function Profile(){return <div className="panel ai-profile"><div className="row"><div><h3>我的健身画像</h3><span className="sub">根据目标、体测和训练行为生成</span></div><button onClick={()=>setEditing(!editing)}>{editing?'取消编辑':'编辑画像'}</button></div>{!editing?<><div className="ai-tags">{(profileData.tags||[]).map(x=><span key={x}>{x}</span>)}</div><div className="ai-facts">{(profileData.evidence||[]).map(x=><div key={x}>{x}</div>)}</div><div className="stats ai-mini-stats"><div><span className="sub">近30天打卡</span><strong>{profileData.checkins_30d??0}</strong></div><div><span className="sub">已完成训练</span><strong>{profileData.completed_trainings??0}</strong></div><div><span className="sub">待参加预约</span><strong>{profileData.upcoming_bookings??0}</strong></div></div><p className="sub">更新时间：{fmt(profileData.updated_at)}　伤病/禁忌：{profileData.injuries||'未填写'}</p></>:<form className="ai-form" onSubmit={save}><div className="ai-form-grid"><label>训练目标<select name="goal" defaultValue={profileData.goal||'综合体能'}><option>减脂</option><option>增肌</option><option>塑形</option><option>体能提升</option><option>康复训练</option><option>综合体能</option></select></label><label>训练水平<select name="level" defaultValue={profileData.level||'入门'}><option>入门</option><option>初级</option><option>中级</option><option>高级</option></select></label><label>训练时段<select name="preferred_time" defaultValue={profileData.preferred_time||'不限'}><option>不限</option><option>早晨</option><option>上午</option><option>下午</option><option>晚上</option></select></label><label>年龄<input name="age" type="number" min="12" max="100" defaultValue={profileData.age??''}/></label><label>身高（cm）<input name="height_cm" type="number" min="80" max="250" step="0.1" defaultValue={profileData.height_cm??''}/></label><label>体重（kg）<input name="weight_kg" type="number" min="20" max="300" step="0.1" defaultValue={profileData.weight_kg??''}/></label><label>体脂率（%）<input name="body_fat_pct" type="number" min="2" max="70" step="0.1" defaultValue={profileData.body_fat_pct??''}/></label></div><label>伤病/训练禁忌<textarea name="injuries" rows="2" maxLength="120" defaultValue={profileData.injuries||''} placeholder="如无请留空"/></label><div className="actions"><button type="submit" className="primary" disabled={saving}>{saving?'保存中…':'保存并刷新推荐'}</button></div></form>}</div>}
 function Recommendations(){return <div className="panel ai-recommend"><div className="row"><div><h3>个性化推荐</h3><span className="sub">目标匹配 + 时段匹配 + 可预约度 + 历史连续性</span></div><button onClick={load} disabled={loading}>{loading?'加载中…':'刷新推荐'}</button></div>{loading?<p className="blank">正在分析你的画像…</p>:error?<p className="sub">推荐暂不可用，请稍后重试。</p>:<><h4>推荐课程</h4><div className="ai-recs">{courses.length?courses.map(x=><div className="ai-rec" key={x.id}><div className="row"><strong>{x.project}</strong><span className="ai-score">{Math.round(x.score*100)}分</span></div><p>{x.kind===1?'团课':'私教'} · {x.coach}教练 · {x.room}</p><p>{fmt(x.start_at)} – {time(x.end_at)} · 余位 {x.remaining}</p><small>{x.reason}</small><button onClick={()=>go('课程预约')} className="link">去预约</button></div>):<p className="sub">暂无符合条件的未来场次。</p>}</div><h4>推荐教练</h4><div className="ai-recs">{coaches.length?coaches.map(x=><div className="ai-rec" key={x.coach_id}><div className="row"><strong>{x.coach}教练</strong><span className="ai-score">{Math.round(x.score*100)}分</span></div><p>近期可预约 {x.available_slots} 个时段</p><small>{x.reason}</small><button onClick={()=>go('课程预约')} className="link">查看课表</button></div>):<p className="sub">暂无可推荐教练。</p>}</div></>}</div>}
 return <><div className="ai-tabs"><button className={active==='chat'?'selected':''} onClick={()=>setActive('chat')}>智能客服</button><button className={active==='profile'?'selected':''} onClick={()=>setActive('profile')}>我的健身画像</button><button className={active==='recommend'?'selected':''} onClick={()=>setActive('recommend')}>课程与教练推荐</button></div>{active==='chat'&&<div className="ai-layout"><section className="panel ai-chat"><div><h3>AI 健身客服</h3><span className="sub">支持会员卡、预约、课程和教练咨询</span></div><div className="ai-messages">{messages.map((m,i)=><div key={i} className={'ai-message '+m.role}><div>{m.content}</div>{m.meta&&<small>{m.meta}</small>}</div>)}</div><div className="ai-quick">{quick.map(x=><button key={x} onClick={()=>setText(x)}>{x}</button>)}</div><form className="ai-chat-form" onSubmit={send}><input value={text} onChange={e=>setText(e.target.value)} maxLength="500" placeholder="例如：我想预约今晚的瑜伽课"/><button className="primary" disabled={sending||!text.trim()}>{sending?'发送中…':'发送'}</button></form><small className="sub">涉及伤病、退款或安全问题，请以教练/前台确认结果为准。</small></section><Profile/></div>}{active==='profile'&&<Profile/>}{active==='recommend'&&<Recommendations/>}</>}
const tabs=[[],['AI健身助手','课程预约','我的预约','会员卡','打卡记录'],['我的课表','学员预约'],['经营统计','人员管理','卡种管理','项目管理','场地管理','器械管理','课程排期','预约记录','打卡记录','缴费与支出']]
function App(){
 const [s,set]=state(null),[ready,loaded]=state(false),[busy,lock]=state(false),[page,setPage]=state(''),[slot,setSlot]=state(''),[modal,show]=state(null),[message,notify]=state('')
 const go=(p,id='')=>{setPage(p);setSlot(id)}
 const serial=React.useRef(0);async function refresh(){const id=++serial.current;try{const d=await api('state');if(id!==serial.current)return;set(d);if(!tabs[d.user.role].includes(page))go(tabs[d.user.role][0])}
 catch(e){if(id!==serial.current)return;if(e.status===401){set(null);show(null);go('')}else notify(e.message)}finally{loaded(true)}}
 effect(()=>{refresh()},[])
 effect(()=>{if(!message)return;let id=setTimeout(()=>notify(''),4000);return()=>clearTimeout(id)},[message])
 async function run(action){
 if(busy)return
 serial.current++;lock(true);notify('')
 try{const result=await action();show(null);if(result?.message)notify(result.message);await refresh()}
 catch(e){notify(e.message);if(e.status===401||e.status===409){show(null);await refresh()}}
 finally{lock(false)}
 }
 const post=(path,d)=>run(()=>api(path,d)),ask=(title,path,d,text,ok='确定')=>show({title,text,ok,action:()=>post(path,d)}),form=(title,path,fields,extra={},text='')=>show({title,text,fields,action:d=>post(path,{...extra,...d})})
 const props={s,form,post,ask,go,slot,page,notify}
 function schedule(){form('新增场次','manage/slots',[select('project_id','健身项目',s.projects.filter(x=>x.enabled).map(x=>[x.id,x.name+(x.kind===2?'（私教）':'（团课）')])),select('coach_id','教练',names(s.accounts.filter(a=>a.role===2))),select('room_id','场地',s.rooms.filter(x=>x.enabled).map(x=>[x.id,x.name+'（'+x.capacity+'人）'])),field('start_at','上课时间','datetime-local'),field('end_at','下课时间','datetime-local'),field('capacity','人数上限（私教填1）','number',1,num)])}
 function content(){
 if(configs[page])return <Manage key={page} {...props}/>
 if(['课程预约','我的课表','课程排期'].includes(page))return <Slots {...props} open={schedule}/>
 if(['我的预约','预约记录','学员预约'].includes(page))return <Bookings {...props}/>
 if(page==='打卡记录')return <Table cols="会员|营业日|首次打卡时间" rows={s.checkins.map(x=>[x.member||s.user.name,x.biz_date,fmt(x.check_time)])}/>
 if(page==='会员卡')return <Plans {...props}/>
 if(page==='缴费与支出')return <Finance {...props}/>
 if(page==='AI健身助手')return <AIHub {...props}/>
 if(page==='经营统计')return <Reports {...props}/>
 }
 return <>{ready&&!s&&<Login run={run} busy={busy}/>}
 {s&&<><header><Brand/><div className="actions"><span>{s.user.name}　{s.user.login}</span><button onClick={()=>form('修改密码','password',[field('old','原密码','password'),field('password','新密码（至少8位）','password')])}>修改密码</button><button disabled={busy} onClick={()=>post('logout',{})}>退出登录</button></div></header>
 <nav>{tabs[s.user.role].map(t=><button key={t} disabled={busy} className={page===t?'selected':''} onClick={()=>{go(t);if(page===t)refresh()}}>{t}</button>)}</nav>
 <main><div className="top"><h1>{page}</h1><div className="actions"><span className="sub">更新时间　{fmt(s.time)}</span><button disabled={busy} onClick={refresh}>刷新</button></div></div>{content()}</main>
 <footer><span>健身俱乐部管理系统　课程实验</span><span>北京时间　｜　缴费为模拟操作</span></footer></>}
 {modal&&<Dialog modal={modal} busy={busy} close={()=>show(null)}/>}
 {message&&<div role="status" className="notice" onClick={()=>notify('')}>{message}</div>}</>
}
ReactDOM.createRoot(document.getElementById('root')).render(<App/>)

