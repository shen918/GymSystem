from pathlib import Path
import pymysql,secrets,hashlib,hmac,ssl,os
from datetime import date,datetime,timedelta,timezone
from contextlib import contextmanager

ROOT=Path(__file__).resolve().parent
TEST=os.getenv('GYM_TEST')=='1'
DATA=ROOT/('testdata' if TEST else 'data')
DB_HOST=os.getenv('GYM_DB_HOST','127.0.0.1')
DB_PORT=int(os.getenv('GYM_DB_PORT','33387' if TEST else '33386'))
DB_NAME=os.getenv('GYM_DB_NAME','gym')
DB_USER=os.getenv('GYM_DB_USER','gym_app')
WEB_PORT=8766 if TEST else 8765
def now():return datetime.now(timezone(timedelta(hours=8))).replace(tzinfo=None,microsecond=0)
def password(raw,salt=None):
    salt=salt or secrets.token_hex(16)
    return salt+':'+hashlib.pbkdf2_hmac('sha256',raw.encode(),salt.encode(),450000).hex()
def verify(raw,stored):
    return hmac.compare_digest(password(raw,stored.split(':')[0]),stored)

def connect(root=False):
    if root:
        user='root'
        password=os.getenv('GYM_DB_ROOT_PASSWORD') or (DATA/'local.key').read_text().strip()
        database=None
    else:
        user=DB_USER
        password=os.getenv('GYM_DB_PASSWORD') or (DATA/'app.key').read_text().strip()
        database=DB_NAME
    ca=os.getenv('GYM_DB_CA')
    local_ca=DATA/'mysql'/'ca.pem'
    if not ca and DB_HOST in ('127.0.0.1','localhost') and local_ca.exists():ca=str(local_ca)
    ctx=ssl.create_default_context(cafile=ca) if ca else ssl.create_default_context()
    if DB_HOST in ('127.0.0.1','localhost'):ctx.check_hostname=False
    ssl_enabled=os.getenv('GYM_DB_SSL',('false' if DB_HOST in ('127.0.0.1','localhost') else 'true')).lower() not in ('0','false','no','off')
    return pymysql.connect(host=DB_HOST,port=DB_PORT,user=user,
        password=password,database=database,ssl=ctx if ssl_enabled else None,charset='utf8mb4',connect_timeout=10,
        init_command="SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED",
        cursorclass=pymysql.cursors.DictCursor)

class Query:
    def __init__(self,c):self.c=c
    def run(self,sql,*args):
        self.c.execute(sql,args or None)
        return self.c.lastrowid
    def all(self,sql,*args):
        self.run(sql,*args)
        return list(self.c.fetchall())
    def one(self,sql,*args):
        self.run(sql,*args)
        return self.c.fetchone()

@contextmanager
def transaction(root=False):
    with connect(root) as db:
        try:
            with db.cursor() as c:yield Query(c)
            db.commit()
        except Exception:
            db.rollback()
            raise

def initialize():
    if DB_HOST not in ('127.0.0.1','localhost'):
        raise RuntimeError('云数据库由 TiDB Cloud 预置，请先执行 schema.sql；不会在运行时创建数据库或用户')
    path=DATA/'app.key'
    if not path.exists():path.write_text(secrets.token_hex(24))
    with transaction(True) as q:
        q.run('CREATE DATABASE IF NOT EXISTS gym CHARACTER SET utf8mb4')
        q.run('USE gym')
        for statement in (ROOT/'schema.sql').read_text(encoding='utf-8-sig').split(';'):
            if statement.strip():q.run(statement)
        q.run("CREATE USER IF NOT EXISTS 'gym_app'@'localhost' IDENTIFIED BY %s",path.read_text())
        q.run("GRANT SELECT,INSERT,UPDATE ON gym.* TO 'gym_app'@'localhost'")
    with transaction() as q:
        # AI 知识库采用可编辑的 FAQ 记录，首次启动写入安全的业务边界话术。
        faqs=[
            ('card','会员卡怎么办理？','会员可在“会员卡”页面选择卡种并完成模拟缴费，卡期会从当前有效期结束后顺延。','会员卡,办卡,续费,有效期'),
            ('booking','如何预约课程或教练？','进入“课程预约”，可按日期、项目和教练筛选，选择有余位的场次预约；会员卡需覆盖整节课。','预约,课程,教练,报名'),
            ('cancel','如何取消预约？','在“我的预约”中选择尚未开课的预约即可取消；已开课或已结束的场次需要联系前台处理。','取消,退课,改约'),
            ('checkin','健身打卡怎么操作？','到店后进入“打卡记录”点击“到店打卡”，每天只记录一次。','打卡,签到,到店'),
            ('recommend','怎么获得个性化课程和教练推荐？','完善“健身画像”中的目标、水平和时间偏好后，系统会结合预约、打卡和训练记录生成推荐。','推荐,画像,课程,教练'),
            ('safety','我有伤病还能训练吗？','智能客服不能替代医生或教练评估。请先联系教练和专业医疗人员，系统会在推荐中避开你填写的禁忌信息。','伤病,疼痛,康复,受伤'),
        ]
        for intent,question,answer,keywords in faqs:
            q.run('INSERT IGNORE INTO ai_faq(intent,question,answer,keywords) VALUES(%s,%s,%s,%s)',intent,question,answer,keywords)
        if q.one('SELECT id FROM account LIMIT 1'):return
        for login,name,role in [('admin','管理员',3),('coach','陈晨',2),('coach2','李佳',2),('member','林夏',1),('member2','周航',1)]:
            q.run('INSERT INTO account(login,name,role,pwd_hash) VALUES(%s,%s,%s,%s)',login,name,role,password('Gym12345'))
        q.run("INSERT INTO card_plan(name,days,price) VALUES ('30天卡',30,19900),('90天卡',90,49900),('年卡',365,159900)")
        q.run("INSERT INTO project(name,kind) VALUES('核心稳定',1),('力量入门',2),('基础瑜伽',1),('体能训练',2)")
        q.run("INSERT INTO room(name,capacity) VALUES('团操室',12),('力量区',6),('瑜伽室',10)")
        q.run("INSERT INTO equipment(room_id,asset_no,name) VALUES(2,'A001','划船机'),(2,'A002','深蹲架'),(1,'B001','动感单车')")
        t=now()
        for i in range(0,10):
            for hour,course,coach,room,cap in [(9,1,2,1,8),(11,3,3,3,10),(15,2,2,2,1),(19,4,3,2,1)]:
                start=(t+timedelta(days=i)).replace(hour=hour,minute=0,second=0)
                q.run('INSERT INTO session(project_id,coach_id,room_id,start_at,end_at,capacity) VALUES(%s,%s,%s,%s,%s,%s)',course,coach,room,start,start+timedelta(minutes=50),cap)
        # 上一日未登记的一节课，可直接用于演示课后登记。
        prev=(t-timedelta(days=1)).replace(hour=9,minute=0,second=0)
        card=q.run('INSERT INTO card(member_id,plan_id,start_at,end_at) VALUES(5,1,%s,%s)',prev-timedelta(days=2),prev+timedelta(days=28))
        q.run("INSERT INTO payment(order_no,card_id,amount,paid_at) VALUES('DEMO001',%s,19900,%s)",card,prev-timedelta(days=2))
        q.run('INSERT INTO checkin(member_id,biz_date,check_time) VALUES(5,%s,%s)',prev.date(),prev-timedelta(minutes=10))
        slot=q.run('INSERT INTO session(project_id,coach_id,room_id,start_at,end_at,capacity) VALUES(1,2,1,%s,%s,8)',prev,prev+timedelta(minutes=50))
        q.run('INSERT INTO booking(member_id,session_id,created_at) VALUES(5,%s,%s)',slot,prev-timedelta(hours=2))
        q.run("INSERT INTO expense(operator_id,asset_id,reason,amount,spent_at) VALUES(1,1,'划船机维护',8000,%s)",prev)

