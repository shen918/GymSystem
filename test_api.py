"""仅针对 GYM_TEST=1 的独立测试实例，使用新账号与空闲日期。"""
import urllib.request as http, urllib.error,json,uuid
from datetime import datetime,timedelta
from http.cookiejar import CookieJar
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

class Client:
    def __init__(self,name):
        self.conn=http.build_opener(http.ProxyHandler({}),http.HTTPCookieProcessor(CookieJar()))
        self.login=name
    def call(self,path,d=None,expected=200):
        req=http.Request('http://127.0.0.1:8766/api/'+path,data=None if d is None else json.dumps(d).encode(),headers={'Content-Type':'application/json'})
        try:r=self.conn.open(req,timeout=15)
        except urllib.error.HTTPError as e:r=e
        raw=r.read().decode()
        if expected is None:return r.status
        assert r.status==expected,(path,r.status,raw[:200])
        return json.loads(raw)
    def auth(self,signup=False):
        d=dict(login=self.login,password='Gym12345',name=self.login)
        if signup:self.call('register',d)
        self.call('login',d)
        return self.call('state')
def key():return uuid.uuid4().hex
admin=Client('admin')
admin.call('state',None,401)
st=admin.auth()
coach=Client('coach');other=Client('coach2')
cs=coach.auth();other.auth()
today=datetime.fromisoformat(st['time'])
plan=st['plans'][0]
def buy(c):
    order=dict(plan_id=plan['id'],amount=plan['price'],order_no=key())
    c.call('pay',order);c.call('pay',order)
    assert len(c.call('state')['payments'])==1
a,b=Client('a'+key()[:6]),Client('b'+key()[:6])
a.auth(True);b.auth(True)
a.call('expense',dict(amount=10,reason='test'),403)
a.call('reports?start=2026-01-01&end=2026-01-02',None,403)
a.call('checkins',{},400)
a.call('bookings',{'session_id':next(x['id'] for x in st['slots'] if x['start_at']>st['time'])},400)
buy(a);buy(b)
a.call('checkins',{});a.call('checkins',{})
assert len(a.call('state')['checkins'])==1
print('PASS authentication, roles, payment retry, check-in')
room=admin.call('manage/rooms',dict(name='test'+key()[:5],capacity=3))['id']
def schedule(hour,n=1):
    t=(today+timedelta(days=12)).replace(hour=hour,minute=0,second=0)
    return dict(start_at=t.isoformat(),end_at=(t+timedelta(minutes=45)).isoformat(),room_id=room,coach_id=cs['user']['id'],project_id=2,capacity=n)
when=next(h for h in range(23) if not any(s['start_at']==schedule(h)['start_at'] for s in st['slots']))
admin.call('manage/slots',schedule(when,2),400)
slot=admin.call('manage/slots',schedule(when))['id']
admin.call('manage/slots',schedule(when),409)
gate=Barrier(2)
def grab(c):
    gate.wait()
    return c.call('bookings',{'session_id':slot},None)
with ThreadPoolExecutor(2) as pool:assert sorted(pool.map(grab,[a,b]))==[200,409]
matches=[(c,row) for c in (a,b) for row in c.call('state')['bookings'] if row['session_id']==slot]
assert len(matches)==1
winner,row=matches[0];loser=b if winner==a else a
admin.call('manage/rooms',dict(id=room,toggle=True),409)
loser.call('cancel',dict(id=row['id']),409)
coach.call('training',dict(id=row['id'],absent=True),409)
winner.call('cancel',dict(id=row['id']))
loser.call('bookings',dict(session_id=slot))
print('PASS overlap, capacity, parallel booking, cancellation and rebooking')
prev=next((r for r in cs['bookings'] if r['status']==1 and r['end_at']<st['time'] and r['check_time']),None)
if prev:
    d=dict(id=prev['id'],start_at=prev['start_at'],end_at=prev['end_at'],note='深蹲动作练习')
    other.call('training',d,403);coach.call('training',d);coach.call('training',d,409)
    print('PASS coach ownership, training and duplicate prevention')
admin.call('expense',dict(reason='测试支出',amount=-1),400)
day=st['time'][:10]
path=f'reports?start={day}&end={day}'
before=admin.call(path)['items'][0]
admin.call('expense',dict(reason='测试支出',amount='80.01'))
after=admin.call(path)['items'][0]
assert after['net']==before['net']-8001 and after['income']==before['income']
assert admin.call(path+'&period=month')['items'][0]['net']==after['net']
print('PASS expense, cents, monthly and daily reports')

# AI 扩展：画像写入、FAQ 智能客服及带理由的课程/教练推荐。
profile=a.call('ai/profile')
assert profile['member_id']==a.call('state')['user']['id'] and profile['goal']=='综合体能'
updated=a.call('ai/profile',dict(goal='增肌',level='初级',preferred_time='晚上',age=24,height_cm=175,weight_kg=68,body_fat_pct=18,injuries=''))
assert updated['goal']=='增肌' and updated['preferred_time']=='晚上'
answer=a.call('ai/chat',dict(message='我想预约力量课'))
assert answer['intent'] in ('booking','recommend') and answer['transferred'] is False
unknown=a.call('ai/chat',dict(message='请帮我处理一个系统暂时无法识别的问题'))
assert unknown['transferred'] is True
recommend=a.call('ai/recommendations?limit=3')
assert len(recommend['courses'])<=3 and len(recommend['coaches'])<=3
assert all(x['remaining']>0 for x in recommend['courses'])
assert all('reason' in x and 'score' in x for x in recommend['courses'])
safety=a.call('ai/chat',dict(message='膝盖疼还能深蹲吗？'))
assert safety['transferred'] is True
print('PASS AI profile, FAQ customer service and explainable recommendations')
