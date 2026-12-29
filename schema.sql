-- MySQL 8.0 · 单店业务表。金额单位为分，日期时间使用北京时间。
CREATE TABLE IF NOT EXISTS account(
 id BIGINT PRIMARY KEY AUTO_INCREMENT, 
 login VARCHAR(32) NOT NULL UNIQUE,
 pwd_hash VARCHAR(255) NOT NULL, 
 name VARCHAR(32) NOT NULL,
 role TINYINT NOT NULL CHECK(role BETWEEN 1 AND 3), 
 enabled BOOLEAN NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS card_plan(
 id BIGINT PRIMARY KEY AUTO_INCREMENT, 
 name VARCHAR(32) UNIQUE NOT NULL,
 days INT NOT NULL CHECK(days>0),
 price INT NOT NULL CHECK(price>0),
 enabled BOOLEAN NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS card(
 id BIGINT PRIMARY KEY AUTO_INCREMENT,
 member_id BIGINT NOT NULL,
 plan_id BIGINT NOT NULL,
 start_at DATETIME NOT NULL,
 end_at DATETIME NOT NULL,
 FOREIGN KEY(member_id) REFERENCES account(id),
 FOREIGN KEY(plan_id) REFERENCES card_plan(id),
 CHECK(end_at>start_at)
);

CREATE TABLE IF NOT EXISTS payment(
 id BIGINT PRIMARY KEY AUTO_INCREMENT,order_no VARCHAR(64) UNIQUE NOT NULL,
 card_id BIGINT NOT NULL,
 amount INT NOT NULL CHECK(amount>0),
 paid_at DATETIME NOT NULL,INDEX(paid_at),
 FOREIGN KEY(card_id) REFERENCES card(id)
);

CREATE TABLE IF NOT EXISTS project(
 id BIGINT PRIMARY KEY AUTO_INCREMENT,
 name VARCHAR(32) NOT NULL UNIQUE,
 kind TINYINT NOT NULL CHECK(kind IN(1,2)), 
 enabled BOOLEAN NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS room(
 id BIGINT PRIMARY KEY AUTO_INCREMENT,
 name VARCHAR(32) NOT NULL UNIQUE,
 capacity INT NOT NULL CHECK(capacity>0),
 enabled BOOLEAN NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS equipment(
 id BIGINT PRIMARY KEY AUTO_INCREMENT,
 room_id BIGINT NOT NULL,
 asset_no VARCHAR(32) NOT NULL UNIQUE,
 name VARCHAR(32) NOT NULL,
 status BOOLEAN NOT NULL DEFAULT 1,
 FOREIGN KEY(room_id) REFERENCES room(id)
);

CREATE TABLE IF NOT EXISTS session(
 id BIGINT PRIMARY KEY AUTO_INCREMENT,
 project_id BIGINT NOT NULL,
 coach_id BIGINT NOT NULL,
 room_id BIGINT NOT NULL,
 start_at DATETIME NOT NULL,
 end_at DATETIME NOT NULL,
 capacity INT NOT NULL CHECK(capacity>0),
 enabled BOOLEAN NOT NULL DEFAULT 1,
 CHECK(end_at>start_at), 
 INDEX(start_at), 
 INDEX(coach_id,start_at), 
 INDEX(room_id,start_at),
 FOREIGN KEY(project_id) REFERENCES project(id), 
 FOREIGN KEY(coach_id) REFERENCES account(id),
 FOREIGN KEY(room_id) REFERENCES room(id)
);

CREATE TABLE IF NOT EXISTS booking(
 id BIGINT PRIMARY KEY AUTO_INCREMENT,
 member_id BIGINT NOT NULL,session_id BIGINT NOT NULL,
 status TINYINT NOT NULL DEFAULT 1 CHECK(status BETWEEN 1 AND 4),
 created_at DATETIME NOT NULL,
 active_member BIGINT GENERATED ALWAYS AS (IF(status=2,NULL,member_id)) STORED,
 UNIQUE KEY uk_slot(session_id,active_member),
 FOREIGN KEY(member_id) REFERENCES account(id),
 FOREIGN KEY(session_id) REFERENCES session(id)
);

CREATE TABLE IF NOT EXISTS checkin(
 id BIGINT PRIMARY KEY AUTO_INCREMENT,
 member_id BIGINT NOT NULL,
 biz_date DATE NOT NULL,
 check_time DATETIME NOT NULL, 
 UNIQUE KEY uk_checkin_day(member_id,biz_date),
 FOREIGN KEY(member_id) REFERENCES account(id), 
 INDEX(biz_date)
);

CREATE TABLE IF NOT EXISTS training(
 id BIGINT PRIMARY KEY AUTO_INCREMENT,
 booking_id BIGINT NOT NULL UNIQUE,
 start_at DATETIME NOT NULL,
 end_at DATETIME NOT NULL,
 note VARCHAR(200) NOT NULL,
 CHECK(end_at>start_at),
 FOREIGN KEY(booking_id) REFERENCES booking(id),
 INDEX(start_at)
);

CREATE TABLE IF NOT EXISTS expense(
 id BIGINT PRIMARY KEY AUTO_INCREMENT,
 operator_id BIGINT NOT NULL,
 asset_id BIGINT,
 reason VARCHAR(64) NOT NULL,
 amount INT NOT NULL CHECK(amount>0),
 spent_at DATETIME NOT NULL,
 FOREIGN KEY(operator_id) REFERENCES account(id), 
 FOREIGN KEY(asset_id) REFERENCES equipment(id),
 INDEX(spent_at)
);

-- AI 扩展：会员画像、智能客服会话及推荐留痕。画像只保存完成推荐所需的最小化数据。
CREATE TABLE IF NOT EXISTS member_profile(
 id BIGINT PRIMARY KEY AUTO_INCREMENT,
 member_id BIGINT NOT NULL UNIQUE,
 goal VARCHAR(16) NOT NULL DEFAULT '综合体能',
 age INT,
 height_cm DECIMAL(5,1),
 weight_kg DECIMAL(5,1),
 body_fat_pct DECIMAL(4,1),
 level VARCHAR(16) NOT NULL DEFAULT '入门',
 preferred_time VARCHAR(16) NOT NULL DEFAULT '不限',
 injuries VARCHAR(120) NOT NULL DEFAULT '',
 updated_at DATETIME NOT NULL,
 FOREIGN KEY(member_id) REFERENCES account(id),
 CHECK(age IS NULL OR (age BETWEEN 12 AND 100)),
 CHECK(height_cm IS NULL OR (height_cm BETWEEN 80 AND 250)),
 CHECK(weight_kg IS NULL OR (weight_kg BETWEEN 20 AND 300)),
 CHECK(body_fat_pct IS NULL OR (body_fat_pct BETWEEN 2 AND 70))
);

CREATE TABLE IF NOT EXISTS ai_faq(
 id BIGINT PRIMARY KEY AUTO_INCREMENT,
 intent VARCHAR(32) NOT NULL,
 question VARCHAR(160) NOT NULL,
 answer VARCHAR(500) NOT NULL,
 keywords VARCHAR(255) NOT NULL DEFAULT '',
 enabled BOOLEAN NOT NULL DEFAULT 1,
 UNIQUE KEY uk_ai_faq_question(question)
);

CREATE TABLE IF NOT EXISTS ai_chat_message(
 id BIGINT PRIMARY KEY AUTO_INCREMENT,
 member_id BIGINT NOT NULL,
 user_text VARCHAR(500) NOT NULL,
 intent VARCHAR(32) NOT NULL,
 confidence DECIMAL(5,4) NOT NULL,
 answer VARCHAR(800) NOT NULL,
 transferred BOOLEAN NOT NULL DEFAULT 0,
 created_at DATETIME NOT NULL,
 FOREIGN KEY(member_id) REFERENCES account(id),
 INDEX(member_id,created_at)
);

CREATE TABLE IF NOT EXISTS ai_recommendation_log(
 id BIGINT PRIMARY KEY AUTO_INCREMENT,
 member_id BIGINT NOT NULL,
 item_type VARCHAR(16) NOT NULL,
 item_id BIGINT NOT NULL,
 score DECIMAL(8,5) NOT NULL,
 reason VARCHAR(255) NOT NULL,
 created_at DATETIME NOT NULL,
 FOREIGN KEY(member_id) REFERENCES account(id),
 INDEX(member_id,created_at)
);

CREATE OR REPLACE SQL SECURITY INVOKER VIEW v_roster AS
 SELECT s.coach_id,b.session_id,a.name member_name,b.status,b.id booking_id,b.member_id
 FROM booking b JOIN session s ON b.session_id=s.id JOIN account a ON b.member_id=a.id;
 
CREATE OR REPLACE SQL SECURITY INVOKER VIEW v_cash AS
 SELECT biz_date,SUM(income) income,SUM(expense) expense,SUM(income)-SUM(expense) net
 FROM (SELECT DATE(paid_at) biz_date,amount income,0 expense FROM payment
 UNION ALL SELECT DATE(spent_at),0,amount FROM expense) q GROUP BY biz_date;
