"""角色权限、业务接口和统计查询。时间统一使用北京时间。"""
from store import ROOT,transaction,now,verify,password
from datetime import datetime,timedelta,date
from fastapi import FastAPI, Request, Response, HTTPException, Depends
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware
from starlette.middleware.cors import CORSMiddleware
import pymysql,secrets,time,re,os
from decimal import Decimal,InvalidOperation

app=FastAPI(title='健身俱乐部管理系统')
def env_list(name,defaults):
    values=[x.strip() for x in os.getenv(name,'').split(',') if x.strip()]
    return list(dict.fromkeys([*defaults,*values]))

# Render sets GYM_FRONTEND_ORIGINS to the exact Pages origin, e.g. https://user.github.io.
FRONTEND_ORIGINS=env_list('GYM_FRONTEND_ORIGINS',['http://127.0.0.1:8765','http://localhost:8765'])
ALLOWED_HOSTS=env_list('GYM_ALLOWED_HOSTS',['127.0.0.1','localhost','gym-system-api.onrender.com','*.onrender.com'])
# Cross-site Pages -> Render requests require this exact cookie policy. Set
# GYM_COOKIE_SECURE=false only for an intentional plain-HTTP local test.
COOKIE_SECURE=os.getenv('GYM_COOKIE_SECURE','true').lower() in ('1','true','yes','on')
COOKIE_SAMESITE='none' if COOKIE_SECURE else 'lax'
app.add_middleware(TrustedHostMiddleware,allowed_hosts=ALLOWED_HOSTS)
app.add_middleware(CORSMiddleware,allow_origins=FRONTEND_ORIGINS,allow_credentials=True,
                   allow_methods=['GET','POST','OPTIONS'],allow_headers=['Content-Type'])
tokens={}
MEMBER,COACH,ADMIN=1,2,3

def check(ok,msg,status=400):
    if not ok:raise HTTPException(status,msg)

def string(d,key,limit=32):
    v=d.get(key,'')
    check(isinstance(v,str) and 0<len(v.strip())<=limit,f'请填写有效内容，长度不超过{limit}字')
    return v.strip()

def number(d,k,maximum=2147483647):
    x=str(d.get(k,''))
    check(re.fullmatch('[0-9]{1,10}',x) and 0<int(x)<=maximum,'请输入有效的正整数')
    return int(x)

def money(d,k):
    try:x=Decimal(str(d.get(k)))
    except InvalidOperation:raise HTTPException(400,'请输入金额')
    check(x.is_finite() and Decimal('0.01')<=x<=999999 and x.as_tuple().exponent>=-2,'金额应为0.01至999999元，最多两位小数')
    return int(x*100)

def stamp(d,k):
    try:v=datetime.fromisoformat(d[k])
    except (KeyError,ValueError,TypeError):raise HTTPException(400,'请填写日期时间')
    check(not v.tzinfo and 2000<=v.year<=2100,'日期不在有效范围内')
    return v.replace(microsecond=0)

@app.middleware('http')
async def origin_guard(req:Request,call_next):
    origin=req.headers.get('origin')
    same_origin=f"{req.url.scheme}://{req.headers.get('host','')}"
    if req.method in ('POST','PUT','PATCH','DELETE') and origin and origin not in FRONTEND_ORIGINS and origin!=same_origin:
        return JSONResponse({'detail':'请求来源无效'},403)
    res=await call_next(req)
    res.headers['Cache-Control']='no-store'
    res.headers['X-Frame-Options']='DENY'
    return res

@app.exception_handler(pymysql.IntegrityError)
def conflict(req,exc):return JSONResponse({'detail':'账号、编号、名称或记录重复，请核对后重试'},409)
@app.exception_handler(pymysql.OperationalError)
def db_error(req,exc):return JSONResponse({'detail':'数据库暂时忙，请刷新后重试'},503)

def user(req:Request):
    token=req.cookies.get('gym')
    item=tokens.get(token)
    check(item and item[1]>time.time(),'请重新登录',401)
    with transaction() as q:
        u=q.one('SELECT id,login,name,role FROM account WHERE id=%s AND enabled=1',item[0])
    check(u,'账号已停用',401)
    return u

def role(u,*roles):check(u['role'] in roles,'没有操作权限',403)
def login_name(d):
    name=string(d,'login')
    check(re.fullmatch('[a-zA-Z0-9_]{3,32}',name),'账号需为3至32位字母、数字或下划线')
    return name
def new_password(d):
    v=string(d,'password',72)
    check(len(v)>=8,'密码至少8位')
    return password(v)

# ---------- AI 扩展 ----------
# 这些能力使用可解释的规则和加权排序实现，离线即可运行；后续可将分类器或向量检索替换在同一接口后面。
AI_GOALS={'减脂','增肌','塑形','体能提升','康复训练','综合体能'}
AI_LEVELS={'入门','初级','中级','高级'}
AI_TIMES={'不限','早晨','上午','下午','晚上'}
AI_GOAL_WORDS={
    '减脂':('体能','瑜伽','核心'), '增肌':('力量','体能'), '塑形':('瑜伽','核心','力量'),
    '体能提升':('体能','核心','力量'), '康复训练':('瑜伽','核心'), '综合体能':('体能','核心','力量','瑜伽')
}

def _profile_row(q,member_id):
    row=q.one('SELECT * FROM member_profile WHERE member_id=%s',member_id)
    if row:return row
    t=now()
    q.run("INSERT INTO member_profile(member_id,updated_at) VALUES(%s,%s)",member_id,t)
    return q.one('SELECT * FROM member_profile WHERE member_id=%s',member_id)

def _profile_summary(q,member_id,create=True):
    p=_profile_row(q,member_id) if create else q.one('SELECT * FROM member_profile WHERE member_id=%s',member_id)
    if not p:return None
    stats=q.one('''SELECT
        (SELECT COUNT(*) FROM checkin WHERE member_id=%s AND biz_date>=CURRENT_DATE-INTERVAL 30 DAY) checkins30,
        (SELECT COUNT(*) FROM booking WHERE member_id=%s AND status=3) trainings,
        (SELECT COUNT(*) FROM booking WHERE member_id=%s AND status=1) upcoming''',member_id,member_id,member_id)
    bmi=None
    if p.get('height_cm') and p.get('weight_kg'):
        bmi=round(float(p['weight_kg'])/((float(p['height_cm'])/100)**2),1)
    goal=p['goal']
    tags=[goal]
    if bmi is not None:
        if bmi>=25 and '减脂' not in tags:tags.append('体重管理')
        elif bmi<18.5 and '增肌' not in tags:tags.append('营养增肌')
    if int(stats['checkins30'] or 0)>=8:tags.append('高频训练')
    elif int(stats['checkins30'] or 0)==0:tags.append('待建立习惯')
    evidence=[f"训练目标：{goal}",f"训练水平：{p['level']}"]
    if bmi is not None:evidence.append(f"BMI：{bmi}")
    evidence.append(f"近30天打卡：{int(stats['checkins30'] or 0)}次")
    return {
        'member_id':member_id,'goal':goal,'level':p['level'],'preferred_time':p['preferred_time'],
        'age':p['age'],'height_cm':float(p['height_cm']) if p.get('height_cm') is not None else None,
        'weight_kg':float(p['weight_kg']) if p.get('weight_kg') is not None else None,
        'body_fat_pct':float(p['body_fat_pct']) if p.get('body_fat_pct') is not None else None,
        'injuries':p['injuries'],'bmi':bmi,'tags':tags,'evidence':evidence,
        'checkins_30d':int(stats['checkins30'] or 0),'completed_trainings':int(stats['trainings'] or 0),
        'upcoming_bookings':int(stats['upcoming'] or 0),'updated_at':p['updated_at']
    }

def _decimal_optional(d,key,lo,hi,places=1):
    value=d.get(key)
    if value in (None,''):return None
    try:x=Decimal(str(value))
    except InvalidOperation:raise HTTPException(400,f'{key}格式不正确')
    check(x.is_finite() and Decimal(str(lo))<=x<=Decimal(str(hi)) and -x.as_tuple().exponent<=places,f'{key}超出范围')
    return x

@app.get('/api/ai/profile')
def ai_profile(member_id:int=None,u=Depends(user)):
    if u['role']==MEMBER:
        check(member_id in (None,u['id']),'会员只能查看自己的画像',403)
        member_id=u['id']
    else:
        role(u,ADMIN)
        check(member_id is not None and member_id>0,'请指定会员编号')
    with transaction() as q:
        check(q.one('SELECT id FROM account WHERE id=%s AND role=1',member_id),'会员不存在')
        return _profile_summary(q,member_id)

@app.post('/api/ai/profile')
def save_ai_profile(d:dict,u=Depends(user)):
    role(u,MEMBER)
    goal=d.get('goal','综合体能')
    level=d.get('level','入门')
    preferred=d.get('preferred_time','不限')
    check(goal in AI_GOALS,'训练目标无效')
    check(level in AI_LEVELS,'训练水平无效')
    check(preferred in AI_TIMES,'训练时段无效')
    age=d.get('age')
    if age not in (None,''):
        try:age=int(age)
        except (ValueError,TypeError):raise HTTPException(400,'年龄格式不正确')
        check(12<=age<=100,'年龄应在12至100岁之间')
    else:age=None
    injuries=d.get('injuries','')
    check(isinstance(injuries,str) and len(injuries.strip())<=120,'伤病/禁忌说明不超过120字')
    h=_decimal_optional(d,'height_cm',80,250)
    w=_decimal_optional(d,'weight_kg',20,300)
    fat=_decimal_optional(d,'body_fat_pct',2,70)
    with transaction() as q:
        q.run('''INSERT INTO member_profile(member_id,goal,age,height_cm,weight_kg,body_fat_pct,level,preferred_time,injuries,updated_at)
            VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
            ON DUPLICATE KEY UPDATE goal=VALUES(goal),age=VALUES(age),height_cm=VALUES(height_cm),weight_kg=VALUES(weight_kg),
            body_fat_pct=VALUES(body_fat_pct),level=VALUES(level),preferred_time=VALUES(preferred_time),injuries=VALUES(injuries),updated_at=VALUES(updated_at)''',
            u['id'],goal,age,h,w,fat,level,preferred,injuries.strip(),now())
        return _profile_summary(q,u['id'])

@app.post('/api/ai/chat')
def ai_chat(d:dict,u=Depends(user)):
    role(u,MEMBER)
    question=d.get('message',d.get('text',''))
    check(isinstance(question,str) and 0<len(question.strip())<=500,'请输入1至500字的问题')
    text=question.strip().lower()
    with transaction() as q:
        rows=q.all('SELECT intent,answer,keywords FROM ai_faq WHERE enabled=1')
        best=None;best_score=0
        for row in rows:
            kws=[x.strip().lower() for x in (row['keywords'] or '').split(',') if x.strip()]
            score=sum((2 if kw in text else 0) for kw in kws)
            if score>best_score:best,best_score=row,score
        # 关键词命中越多置信度越高；低置信度时明确转人工，避免编造答案。
        confidence=min(0.98,0.45+0.13*best_score) if best else 0.25
        # 伤病和安全相关问题即使命中 FAQ 也转人工，避免把客服话术当成医疗建议。
        transferred=confidence<0.65 or bool(best and best['intent']=='safety')
        if best and best['intent']=='safety':
            intent,answer=best['intent'],best['answer']+' 已为你标记人工跟进。'
        elif best and not transferred:
            intent,answer=best['intent'],best['answer']
        else:
            intent='人工服务'
            answer='我暂时无法准确判断你的问题，已为你转接前台人工服务。涉及疼痛、伤病、退款或安全问题，请直接联系教练或前台确认。'
        q.run('''INSERT INTO ai_chat_message(member_id,user_text,intent,confidence,answer,transferred,created_at)
            VALUES(%s,%s,%s,%s,%s,%s,%s)''',u['id'],question.strip(),intent,confidence,answer,int(transferred),now())
    return {'intent':intent,'confidence':round(confidence,3),'answer':answer,'transferred':transferred,'source':'faq+规则分类'}

@app.get('/api/ai/recommendations')
def ai_recommendations(limit:int=3,u=Depends(user)):
    role(u,MEMBER)
    check(1<=limit<=10,'推荐数量应在1至10之间')
    t=now()
    with transaction() as q:
        profile=_profile_summary(q,u['id'])
        # 会员历史偏好的项目用于连续性加分；推荐只对未来、仍有余位的场次进行候选过滤。
        history=q.all('''SELECT p.name,COUNT(*) n FROM booking b JOIN session s ON b.session_id=s.id
            JOIN project p ON p.id=s.project_id WHERE b.member_id=%s AND b.status=3 GROUP BY p.id ORDER BY n DESC''',u['id'])
        history_names={x['name'] for x in history}
        rows=q.all('''SELECT s.id,s.start_at,s.end_at,s.capacity,s.coach_id,a.name coach,p.name project,p.kind,r.name room,
            s.capacity-(SELECT COUNT(*) FROM booking b WHERE b.session_id=s.id AND b.status<>2) remaining
            FROM session s JOIN project p ON p.id=s.project_id JOIN room r ON r.id=s.room_id JOIN account a ON a.id=s.coach_id
            WHERE s.enabled AND p.enabled AND r.enabled AND a.enabled AND s.start_at>%s
              AND (SELECT COUNT(*) FROM booking b WHERE b.session_id=s.id AND b.status<>2)<s.capacity
            ORDER BY s.start_at LIMIT 120''',t)
        goal_words=AI_GOAL_WORDS.get(profile['goal'],AI_GOAL_WORDS['综合体能'])
        def time_score(dt):
            pref=profile['preferred_time'];h=dt.hour
            if pref=='不限':return 1.0
            if pref=='早晨':return 1.0 if h<9 else (0.5 if h<11 else 0.0)
            if pref=='上午':return 1.0 if 9<=h<12 else 0.2
            if pref=='下午':return 1.0 if 13<=h<18 else 0.2
            return 1.0 if h>=18 else 0.2
        courses=[]
        for row in rows:
            name=row['project']
            goal_match=1.0 if any(w in name for w in goal_words) else 0.35
            ts=time_score(row['start_at'])
            availability=min(1.0,float(row['remaining'])/max(1,row['capacity']))
            continuity=1.0 if name in history_names else 0.5
            score=0.45*goal_match+0.25*ts+0.20*availability+0.10*continuity
            reasons=[]
            if goal_match>=0.9:reasons.append(f"匹配{profile['goal']}目标")
            if ts>=0.9:reasons.append('符合你的时段偏好')
            if continuity>=0.9:reasons.append('延续你练过的项目')
            if not reasons:reasons.append('根据当前画像综合排序')
            courses.append({'id':row['id'],'project':name,'kind':row['kind'],'coach_id':row['coach_id'],'coach':row['coach'],
                'room':row['room'],'start_at':row['start_at'],'end_at':row['end_at'],'remaining':int(row['remaining']),
                'score':round(score,4),'reason':'；'.join(reasons)})
        courses=sorted(courses,key=lambda x:(x['score'],x['start_at']),reverse=True)[:limit]
        # 教练推荐聚合其未来可授课场次，加入会员历史合作与空档度，保证可解释。
        by_coach={}
        for c in rows:
            item=by_coach.setdefault(c['coach_id'],{'coach_id':c['coach_id'],'coach':c['coach'],'slots':[],'projects':set()})
            item['slots'].append(c);item['projects'].add(c['project'])
        coaches=[]
        for cid,item in by_coach.items():
            goal_match=max((1.0 if any(w in p for w in goal_words) else 0.35 for p in item['projects']),default=0.35)
            preferred_slots=sum(1 for s in item['slots'] if time_score(s['start_at'])>=0.9)
            time_match=preferred_slots/max(1,len(item['slots']))
            same=q.one('''SELECT COUNT(*) n FROM booking b JOIN session s ON b.session_id=s.id
                WHERE b.member_id=%s AND s.coach_id=%s AND b.status=3''',u['id'],cid)['n']
            continuity=1.0 if same else 0.45
            availability=min(1.0,len(item['slots'])/5)
            score=0.45*goal_match+0.25*continuity+0.20*time_match+0.10*availability
            reasons=[]
            if goal_match>=0.9:reasons.append(f"擅长匹配{profile['goal']}的课程")
            if same:reasons.append('有与你共同训练的记录')
            if preferred_slots:reasons.append('有符合偏好的可预约时段')
            if not reasons:reasons.append('近期有可预约场次')
            coaches.append({'coach_id':cid,'coach':item['coach'],'available_slots':len(item['slots']),'score':round(score,4),'reason':'；'.join(reasons)})
        coaches=sorted(coaches,key=lambda x:x['score'],reverse=True)[:limit]
        for c in courses:q.run('INSERT INTO ai_recommendation_log(member_id,item_type,item_id,score,reason,created_at) VALUES(%s,%s,%s,%s,%s,%s)',u['id'],'course',c['id'],c['score'],c['reason'],t)
        for c in coaches:q.run('INSERT INTO ai_recommendation_log(member_id,item_type,item_id,score,reason,created_at) VALUES(%s,%s,%s,%s,%s,%s)',u['id'],'coach',c['coach_id'],c['score'],c['reason'],t)
    return {'profile':profile,'courses':courses,'coaches':coaches,'algorithm':'目标匹配+时段匹配+可预约度+历史连续性加权','generated_at':t}

@app.post('/api/login')
def login(d:dict,res:Response):
    with transaction() as q:
        u=q.one('SELECT * FROM account WHERE login=%s',login_name(d))
    check(u and u['enabled'] and verify(string(d,'password',72),u['pwd_hash']),'账号或密码不正确，或账号已停用')
    key=secrets.token_urlsafe(32)
    tokens[key]=(u['id'],time.time()+43200)
    res.set_cookie('gym',key,max_age=43200,httponly=True,samesite=COOKIE_SAMESITE,secure=COOKIE_SECURE)
    return {'name':u['name']}

@app.post('/api/logout')
def logout(req:Request,res:Response):
    tokens.pop(req.cookies.get('gym'),None)
    res.delete_cookie('gym',httponly=True,samesite=COOKIE_SAMESITE,secure=COOKIE_SECURE)
    return {}

@app.post('/api/register')
def register(d:dict):
    with transaction() as q:
        q.run('INSERT INTO account(login,name,role,pwd_hash) VALUES(%s,%s,1,%s)',login_name(d),string(d,'name'),new_password(d))
    return {'message':'注册成功，请登录'}

@app.post('/api/password')
def change(d:dict,u=Depends(user)):
    with transaction() as q:
        old=q.one('SELECT pwd_hash FROM account WHERE id=%s FOR UPDATE',u['id'])
        check(verify(string(d,'old',72),old['pwd_hash']),'原密码不正确')
        q.run('UPDATE account SET pwd_hash=%s WHERE id=%s',new_password(d),u['id'])
    for k,v in list(tokens.items()):
        if v[0]==u['id']:tokens.pop(k,None)
    return {'message':'密码已修改，请重新登录'}

slots="""SELECT s.*,p.name project,p.kind,r.name room,a.name coach,
(p.enabled AND r.enabled AND a.enabled AND s.enabled) available,
s.capacity-(SELECT COUNT(*) FROM booking b WHERE b.session_id=s.id AND b.status<>2) remaining
FROM session s JOIN project p ON p.id=s.project_id JOIN room r ON r.id=s.room_id JOIN account a ON a.id=s.coach_id """
roster="""SELECT b.id,b.session_id,b.status,b.created_at,s.start_at,s.end_at,p.name project,r.name room,
 a.name coach,m.name `member`,c.check_time,t.note,t.start_at actual_start,t.end_at actual_end
 FROM booking b JOIN session s ON b.session_id=s.id JOIN project p ON p.id=s.project_id
 JOIN room r ON r.id=s.room_id JOIN account a ON a.id=s.coach_id JOIN account m ON m.id=b.member_id
 LEFT JOIN checkin c ON c.member_id=b.member_id AND c.biz_date=DATE(s.start_at)
 LEFT JOIN training t ON t.booking_id=b.id """
payments="""SELECT p.order_no,p.paid_at,p.amount,c.end_at,a.name `member`,pl.name plan FROM payment p
 JOIN card c ON c.id=p.card_id JOIN account a ON a.id=c.member_id JOIN card_plan pl ON pl.id=c.plan_id """
@app.get('/api/state')
def state(u=Depends(user)):
    uid=u['id']
    t=now()
    obj={'user':u,'time':t}
    with transaction() as q:
        if u['role']==MEMBER:
            obj['ai_profile']=_profile_summary(q,uid)
            obj['cards']=q.all('SELECT c.*,p.name plan FROM card c JOIN card_plan p ON p.id=c.plan_id WHERE member_id=%s ORDER BY end_at DESC',uid)
            obj['checkins']=q.all('SELECT * FROM checkin WHERE member_id=%s ORDER BY check_time DESC',uid)
            obj['payments']=q.all(payments+' WHERE c.member_id=%s ORDER BY p.id DESC',uid)
            obj['plans']=q.all('SELECT * FROM card_plan WHERE enabled=1')
            obj['slots']=q.all(slots+' WHERE s.end_at>%s AND s.enabled AND a.enabled AND p.enabled AND r.enabled ORDER BY s.start_at',t)
            obj['bookings']=q.all(roster+' WHERE b.member_id=%s ORDER BY s.start_at DESC,b.id DESC',uid)
        elif u['role']==COACH:
            obj['slots']=q.all(slots+' WHERE s.coach_id=%s AND s.enabled ORDER BY s.start_at',uid)
            obj['bookings']=q.all(roster+' WHERE s.coach_id=%s AND b.status<>2 ORDER BY s.start_at DESC',uid)
        else:
            obj['accounts']=q.all('SELECT a.id,a.name,a.login,a.enabled,a.role,(SELECT MAX(end_at) FROM card WHERE member_id=a.id) expiry FROM account a ORDER BY role,id')
            for key,table in [('rooms','room'),('equipment','equipment'),('projects','project'),('plans','card_plan')]:
                obj[key]=q.all('SELECT * FROM '+table+' ORDER BY id')
            obj['slots']=q.all(slots+' ORDER BY s.start_at')
            obj['bookings']=q.all(roster+' ORDER BY s.start_at DESC,b.id DESC')
            obj['payments']=q.all(payments+' ORDER BY p.id DESC')
            obj['expenses']=q.all('SELECT e.*,a.name `operator`,m.asset_no FROM expense e JOIN account a ON a.id=e.operator_id LEFT JOIN equipment m ON m.id=e.asset_id ORDER BY e.id DESC')
            obj['checkins']=q.all('SELECT c.*,a.name `member` FROM checkin c JOIN account a ON c.member_id=a.id ORDER BY check_time DESC')
    return obj

@app.post('/api/pay')
def pay(d:dict,u=Depends(user)):
    role(u,MEMBER)
    uid=u['id']
    order=string(d,'order_no',64)
    check(re.fullmatch('[A-Za-z0-9-]{12,64}',order),'订单号格式错误')
    pid=number(d,'plan_id')
    with transaction() as q:
        q.run('SELECT id FROM account WHERE id=%s FOR UPDATE',uid)
        old=q.one('SELECT c.member_id,c.plan_id FROM payment p JOIN card c ON p.card_id=c.id WHERE order_no=%s',order)
        if old:
            check(old['member_id']==uid and old['plan_id']==pid,'订单号冲突',409)
            return {'message':'此订单已处理，未重复扣款'}
        plan=q.one('SELECT * FROM card_plan WHERE id=%s AND enabled FOR UPDATE',pid)
        check(plan,'卡种已停用')
        check(number(d,'amount')==plan['price'],'价格有变，请刷新后重试')
        t=now()
        start=max(t,q.one('SELECT MAX(end_at) e FROM card WHERE member_id=%s',uid)['e'] or t)
        end=start+timedelta(days=plan['days'])
        cid=q.run('INSERT INTO card(member_id,plan_id,start_at,end_at) VALUES(%s,%s,%s,%s)',uid,pid,start,end)
        q.run('INSERT INTO payment(order_no,card_id,amount,paid_at) VALUES(%s,%s,%s,%s)',order,cid,plan['price'],t)
    return {'message':'模拟缴费成功，卡期至 '+str(end)}

@app.post('/api/checkins')
def checkin(u=Depends(user)):
    role(u,MEMBER)
    t=now()
    with transaction() as q:
        check(q.one('SELECT id FROM card WHERE member_id=%s AND start_at<=%s AND end_at>%s',u['id'],t,t),'请先办理有效会员卡')
        q.run('INSERT INTO checkin(member_id,biz_date,check_time) VALUES(%s,%s,%s) ON DUPLICATE KEY UPDATE id=id',u['id'],t.date(),t)
        row=q.one('SELECT check_time FROM checkin WHERE member_id=%s AND biz_date=%s',u['id'],t.date())
    return {'message':'今日已打卡 '+str(row['check_time'])}

@app.post('/api/bookings')
def reserve(d:dict,u=Depends(user)):
    role(u,MEMBER)
    uid,sid=u['id'],number(d,'session_id')
    with transaction() as q:
        q.run('SELECT id FROM account WHERE id=%s FOR UPDATE',uid)
        s=q.one("""SELECT s.* FROM session s JOIN project p ON p.id=s.project_id JOIN room r ON s.room_id=r.id
         JOIN account a ON a.id=s.coach_id WHERE s.id=%s AND p.enabled AND r.enabled AND a.enabled AND s.enabled FOR UPDATE""",sid)
        check(s and s['start_at']>now(),'该场次已开课或停止预约',409)
        check(
              q.one('SELECT id FROM card WHERE member_id=%s AND end_at>=%s',uid,s['end_at']),'会员卡需覆盖整节课，请先办卡或续费')
        conflict=q.one("""SELECT b.id FROM booking b JOIN session s ON b.session_id=s.id
            WHERE b.member_id=%s AND b.status=1 AND s.start_at<%s AND s.end_at>%s""",uid,s['end_at'],s['start_at'])
        check(not conflict,'该时段已有预约',409)
        n=q.one('SELECT COUNT(*) n FROM booking WHERE session_id=%s AND status<>2',sid)['n']
        check(n<s['capacity'],'场次已满，请选择其他时间',409)
        bid=q.run('INSERT INTO booking(member_id,session_id,created_at) VALUES(%s,%s,%s)',uid,sid,now())
    return {'message':'预约成功','id':bid}

@app.post('/api/cancel')
def cancel(d:dict,u=Depends(user)):
    role(u,MEMBER)
    with transaction() as q:
        row=q.one('SELECT b.*,s.start_at FROM booking b JOIN session s ON b.session_id=s.id WHERE b.id=%s AND member_id=%s FOR UPDATE',number(d,'id'),u['id'])
        check(row and row['status']==1 and row['start_at']>now(),'仅能取消本人尚未开课的有效预约',409)
        q.run('UPDATE booking SET status=2 WHERE id=%s',row['id'])
    return {'message':'已取消预约'}

@app.post('/api/training')
def train(d:dict,u=Depends(user)):
    role(u,COACH)
    with transaction() as q:
        row=q.one('SELECT b.*,s.start_at,s.end_at FROM booking b JOIN session s ON s.id=b.session_id WHERE b.id=%s AND coach_id=%s FOR UPDATE',number(d,'id'),u['id'])
        check(row,'只能登记本人负责的场次',403)
        check(row['status']==1 and row['end_at']<=now(),'请在下课后登记，每人每场只能登记一次',409)
        absent=d.get('absent') is True
        if not absent:
            a,b=stamp(d,'start_at'),stamp(d,'end_at')
            check(row['start_at']<=a<b<=row['end_at'],'实际指导起止时间必须在课内')
            check(q.one('SELECT id FROM checkin WHERE member_id=%s AND biz_date=%s AND check_time<%s',row['member_id'],a.date(),b),'未查到课前或课中打卡记录')
            q.run('INSERT INTO training(booking_id,start_at,end_at,note) VALUES(%s,%s,%s,%s)',row['id'],a,b,string(d,'note',200))
        q.run('UPDATE booking SET status=%s WHERE id=%s',4 if absent else 3,row['id'])
    return {'message':'已登记缺席' if absent else '已登记训练'}

# 资源类型由白名单决定。已有历史的记录使用停用代替物理删除。
tables={'accounts':'account','plans':'card_plan','rooms':'room','projects':'project','equipment':'equipment','slots':'session'}
@app.post('/api/manage/{kind}')
def manage(kind:str,d:dict,u=Depends(user)):
    role(u,ADMIN)
    check(kind in tables,'类型无效')
    table=tables[kind]
    ident=number(d,'id') if d.get('id') else None
    with transaction() as q:
        # 串行处理管理员的排课及资源变更
        q.run('SELECT id FROM account WHERE role=3 ORDER BY id LIMIT 1 FOR UPDATE')
        before=None
        if ident:
            before=q.one('SELECT * FROM '+table+' WHERE id=%s FOR UPDATE',ident)
            check(before and before.get('role')!=3,'无法修改该记录')
        if d.get('toggle') and before:
            field='status' if kind=='equipment' else 'enabled'
            if before[field]:
                cond={'accounts':'(s.coach_id=%s OR b.member_id=%s)','rooms':'s.room_id=%s','projects':'s.project_id=%s','slots':'s.id=%s'}.get(kind)
                if cond:
                    check(not q.one('SELECT b.id FROM booking b JOIN session s ON b.session_id=s.id WHERE b.status=1 AND '+cond,*([ident]*cond.count('%s'))),'仍有未处理的预约，暂不能停用',409)
            if kind=='slots':
                check(before['enabled'] and before['start_at']>now(),'只能撤下未来的场次')
            data={field:int(not before[field])}
        elif kind=='accounts':
            data={'name':string(d,'name')}
            if not before:data.update(role=number(d,'role',2),login=login_name(d),pwd_hash=new_password(d))
        elif kind=='plans':
            data={'name':string(d,'name'),'price':money(d,'price'),'days':number(d,'days',3650)}
        elif kind=='projects':
            data={'name':string(d,'name')}
            if not before:data['kind']=number(d,'kind',2)
        elif kind=='rooms':
            data={'name':string(d,'name'),'capacity':number(d,'capacity',999)}
            if ident:
                check(not q.one('SELECT id FROM session WHERE room_id=%s AND enabled AND end_at>%s AND capacity>%s',ident,now(),data['capacity']),'已有排课超过新容量')
        elif kind=='equipment':
            rid=number(d,'room_id')
            check(q.one('SELECT id FROM room WHERE id=%s AND enabled',rid),'场地不可用')
            data={'name':string(d,'name'),'asset_no':string(d,'asset_no'),'room_id':rid}
        else:
            check(not ident,'如需调整时间，请先撤下原场次')
            pid,cid,rid,cap=[number(d,k) for k in ('project_id','coach_id','room_id','capacity')]
            a,b=stamp(d,'start_at'),stamp(d,'end_at')
            check(now()<a<b and a.date()==b.date(),'场次须在未来，同一天内结束')
            pr=q.one('SELECT kind FROM project WHERE id=%s AND enabled',pid)
            room=q.one('SELECT capacity FROM room WHERE id=%s AND enabled',rid)
            check(pr and room and q.one('SELECT id FROM account WHERE id=%s AND role=2 AND enabled',cid),'教练、场地或项目不可用')
            check(cap<=room['capacity'] and (pr['kind']==1 or cap==1),'请核对场地容量，私教课限1人')
            check(not q.one('SELECT id FROM session WHERE enabled AND (room_id=%s OR coach_id=%s) AND start_at<%s AND end_at>%s',rid,cid,b,a),'教练或场地在该时间已排课',409)
            data=dict(project_id=pid,coach_id=cid,room_id=rid,capacity=cap,start_at=a,end_at=b)
        fields=','.join(k+'=%s' for k in data)
        if ident:q.run('UPDATE '+table+' SET '+fields+' WHERE id=%s',*data.values(),ident)
        else:ident=q.run('INSERT INTO '+table+' SET '+fields,*data.values())
    return {'message':'保存成功','id':ident}

@app.post('/api/expense')
def spend(d:dict,u=Depends(user)):
    role(u,ADMIN)
    with transaction() as q:
        asset=number(d,'asset_id') if d.get('asset_id') else None
        check(not asset or q.one('SELECT id FROM equipment WHERE id=%s',asset),'器械不存在')
        q.run('INSERT INTO expense(operator_id,asset_id,reason,amount,spent_at) VALUES(%s,%s,%s,%s,%s)',u['id'],asset,string(d,'reason',64),money(d,'amount'),now())
    return {'message':'已登记支出'}

@app.get('/api/reports')
def reports(start:date,end:date,period:str='day',u=Depends(user)):
    role(u,ADMIN)
    check(0<=(end-start).days<=1095 and 2000<=start.year<=end.year<=2100,'请选择不超过三年的日期范围')
    check(period in ('day','week','month'),'统计维度错误')
    stop=end+timedelta(days=1)
    with transaction() as q:
        cash=q.all('SELECT * FROM v_cash WHERE biz_date>=%s AND biz_date<%s',start,stop)
        visits=q.all('SELECT biz_date,COUNT(*) visits FROM checkin WHERE biz_date>=%s AND biz_date<%s GROUP BY biz_date',start,stop)
        sessions=q.all('SELECT DATE(start_at) biz_date,COUNT(*) trained FROM training WHERE start_at>=%s AND start_at<%s GROUP BY DATE(start_at)',start,stop)
        coaches=q.all("""SELECT a.name,a.login,COUNT(*) trained,COUNT(DISTINCT b.session_id) classes,
            COUNT(DISTINCT b.member_id) members FROM training t JOIN booking b ON t.booking_id=b.id
            JOIN session s ON b.session_id=s.id JOIN account a ON s.coach_id=a.id
            WHERE t.start_at>=%s AND t.start_at<%s GROUP BY a.id ORDER BY trained DESC""",start,stop)
    groups={}
    def bucket(day):
        if period=='month':key=day.strftime('%Y-%m')
        elif period=='week':key=str(day-timedelta(days=day.weekday()))+' 起'
        else:key=str(day)
        return groups.setdefault(key,dict(label=key,income=0,expense=0,net=0,visits=0,trained=0))
    for i in range((stop-start).days):bucket(start+timedelta(days=i))
    for row in cash+visits+sessions:
        result=bucket(row.pop('biz_date'))
        for k,v in row.items():result[k]+=int(v)
    return {'items':list(groups.values())[::-1],'coaches':coaches}

app.mount('/',StaticFiles(directory=ROOT/'web',html=True),name='web')



