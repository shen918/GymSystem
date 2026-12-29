# 部署手册：GitHub Pages（前端）+ Render（后端）+ TiDB Cloud（数据库）

面向本机 `C:\Users\20117\Desktop\软件设计\GymSystem`，全部操作用 Microsoft Edge 完成（本地命令用 cmd 窗口）。
目标地址：前端 `https://<你的GitHub用户名>.github.io/GymSystem/`，后端 `https://gym-system-api.onrender.com`。

## 0　动手前先确认（项目已具备的部分）

| 项 | 现状 | 说明 |
|---|---|---|
| 前端静态化 | `web/index.html` 已用相对路径，并支持 `window.GYM_API_BASE_URL` | 只改这一行即可指向 Render |
| 跨域 | `api.py` 已加 `CORSMiddleware`（带 credentials）、`SameSite=None; Secure` Cookie、Origin 校验 | 由环境变量控制 |
| 云数据库 | `store.py` 参数全部走 `GYM_DB_*` 环境变量，云环境不再拉起本机 mysqld | `initialize()` 在云端会主动拒绝，属预期 |
| Render 配置 | `render.yaml`（服务名 `gym-system-api`、端口 4000、healthCheck `/openapi.json`） | Blueprint 直接读取 |
| Pages 工作流 | `.github/workflows/pages.yml`（push 到 main 时发布 `web/` 目录） | 需在仓库设置里把 Source 选为 GitHub Actions |
| 云库建表与种子 | `deploy/tidb_schema.sql`（TiDB 版建表）、`deploy/tidb_seed.sql`（5 个账号 + 10 天课表 + 演示数据） | 本次新增，必须导入 |
| 依赖 | `requirements.txt` 已补 `cryptography` | PyMySQL 走 TLS 认证需要 |
| 忽略 | `.gitignore` 已排除 `data/`、`python/`、`vendor/`、`.env` | 仓库只约 300 KB |

> 关键前提：云库里没有数据就登录不了。`store.initialize()` 只在 127.0.0.1 时自动建库建表，所以云上必须手工导入下面两个 SQL。

## 1　TiDB Cloud（数据库）

1. Edge 打开 `https://tidbcloud.com`，点 **Sign in**，用 GitHub 账号登录（后面 GitHub、Render 也用同一个，最省事）。
2. 右上 **Create Cluster** → 选 **Starter**（Serverless，免费）→ Region 选 **Tokyo (ap-northeast-1)** 或 **Singapore**（离国内近，延迟低）→ Cluster Name 填 `gym` → **Create**。等 1～3 分钟变绿。
3. 进入集群 → 点 **Connect**：
   - Connection Type：**Public**
   - Connect With：**MySQL CLI**（或 General）
   - 抄下 **Host**（形如 `gateway01.ap-northeast-1.prod.aws.tidbcloud.com`）、**Port** `4000`、**User**（形如 `3a9bxxxx.root`）
   - 点 **Generate Password** → 复制并保存（只显示一次；含 `#`、`@` 等符号不用改，命令行加引号即可）
4. 建库 + 导入（用 **cmd 窗口**，PowerShell 不支持 `<` 重定向；下面的 `HOST`、`USER`、密码换成你自己的）：

```bat
cd /d "C:\Users\20117\Desktop\软件设计\GymSystem"

"D:\MySQL\MySQL Server 8.0\bin\mysql.exe" -h HOST -P 4000 -u USER -p --ssl-mode=REQUIRED --default-character-set=utf8mb4 -e "CREATE DATABASE IF NOT EXISTS gym CHARACTER SET utf8mb4"

"D:\MySQL\MySQL Server 8.0\bin\mysql.exe" -h HOST -P 4000 -u USER -p --ssl-mode=REQUIRED --default-character-set=utf8mb4 -D gym < deploy\tidb_schema.sql

"D:\MySQL\MySQL Server 8.0\bin\mysql.exe" -h HOST -P 4000 -u USER -p --ssl-mode=REQUIRED --default-character-set=utf8mb4 -D gym < deploy\tidb_seed.sql
```

   每条命令都会提示 `Enter password:`，粘贴 TiDB 密码回车。
   最后一条执行完会打印一行统计：`accounts=5  sessions=41  faqs=6`，三个数字对上即导入成功。
   两个 SQL 都用了 `INSERT IGNORE` 与 `CREATE TABLE IF NOT EXISTS`，重复执行不会报错、不会产生重复数据。

   不想用命令行：在 TiDB 控制台左侧 **SQL Editor** 里先执行 `CREATE DATABASE IF NOT EXISTS gym;`，切到 `gym` 库，再把 `deploy` 两个文件的内容整段粘贴执行（若只跑了第一条，逐段执行即可）。

## 2　GitHub（代码仓库 + Pages）

1. Edge → `https://github.com/new` → Repository name 填 `GymSystem` → 选 **Public**（免费账号的 Pages 只支持公开仓库）→ 不要勾 README/gitignore → **Create repository**。
2. 本机 cmd 推送（仓库 `main` 分支还没有提交，第一次需要设置身份；已设置可跳过前两行）：

```bat
cd /d "C:\Users\20117\Desktop\软件设计\GymSystem"
git config user.name "你的名字"
git config user.email "你的邮箱"
git add -A
git commit -m "feat: 健身俱乐部管理系统，支持 Pages 前端与 Render 后端部署"
git remote add origin https://github.com/你的用户名/GymSystem.git
git push -u origin main
```

   首次 push 会弹登录：选 **Sign in with your browser** → Edge 里登录 GitHub → **Authorize**。若 `origin` 已存在，用 `git remote set-url origin 新地址`。
   推送前可 `git status --short` 复核：`python/`、`vendor/`、`data/` 不应出现在列表里。

3. Edge 打开仓库 → **Settings → Pages** → Build and deployment → Source 选 **GitHub Actions**（不要选 Deploy from a branch）。
4. 顶部 **Actions** → 看 `Deploy GymSystem Pages` 是否绿勾（约 30～60 秒）。成功后地址是
   `https://<你的用户名>.github.io/GymSystem/`
   此时打开只会停在"正在连接系统…"、登录失败——因为后端还没上线，属正常。

## 3　Render（后端）

1. Edge → `https://render.com` → **Get Started** → 用 GitHub 登录 → 授权时选 **Only select repositories** → 勾选 `GymSystem`。
2. 顶部 **New +** → **Blueprint** → 选仓库 `GymSystem` → Render 自动识别 `render.yaml`，服务名 `gym-system-api`。
3. 按提示填环境变量（`sync: false` 的都会逐个询问）：

| 变量 | 填什么 |
|---|---|
| `GYM_DB_HOST` | TiDB 的 Host（`gateway01.xxx.prod.aws.tidbcloud.com`） |
| `GYM_DB_USER` | TiDB 的 User（`xxxxxx.root`） |
| `GYM_DB_PASSWORD` | TiDB 生成的那个密码 |
| `GYM_FRONTEND_ORIGINS` | `https://<你的用户名>.github.io`（**只到域名**，不带 `/GymSystem`、不带结尾斜杠） |
| `GYM_DB_CA` | 留空（用系统证书校验 TiDB 的 Let's Encrypt 证书） |

   `GYM_DB_PORT=4000`、`GYM_DB_NAME=gym`、`GYM_DB_SSL=true`、`GYM_COOKIE_SECURE=true`、`GYM_ALLOWED_HOSTS` 已写在 `render.yaml` 里，不用填。
4. **Apply** → 等 Build & Deploy 变 **Live**（首轮 3～5 分钟）。
5. 验证后端：Edge 打开 `https://gym-system-api.onrender.com/openapi.json`，返回 JSON 即成功；`/docs` 可看接口文档（这两个地址不需要登录）。

## 4　把前端指到真实后端

1. Edge 打开仓库 → 进入 `web/index.html` → 右上角铅笔图标 → 把
   `window.GYM_API_BASE_URL=window.GYM_API_BASE_URL||'https://gym-system-api.onrender.com/api';`
   里的地址改成第 3 步实际拿到的 URL（末尾保留 `/api`）→ **Commit changes**（直接提交到 main）。
2. Actions 会重新部署 Pages，等绿勾。
3. 若 Render 上服务名不是 `gym-system-api`（重名时 Render 会自动加后缀），同理改这里，并把 `render.yaml` 里 `GYM_ALLOWED_HOSTS` 的 `value` 一起改成新域名。

## 5　验收清单

1. 打开 `https://<用户名>.github.io/GymSystem/`，用 `admin / Gym12345` 登录 → 人员管理、课程排期、经营统计。
2. 退出 → `member / Gym12345` → 会员卡（30 天卡 199 元模拟支付）→ 课程预约 → 打卡 → 我的预约。
3. 退出 → `member2 / Gym12345` → AI 健身助手（画像、推荐理由、智能客服）。
4. 退出 → `coach / Gym12345` → 学员预约 → 学员预约（可选昨天那节课）→ 登记指导。
5. 刷新页面仍是登录态（Cookie 生效）；F12 → Network 中请求都是 `gym-system-api.onrender.com`、状态 200。
6. 15 分钟无访问后首次打开需约 50 秒冷启动（免费实例休眠），属正常，不是故障。

## 6　排错对照表

| 现象 | 原因 | 处理 |
|---|---|---|
| 页面停在"正在连接系统…"、控制台 `Failed to fetch` | API 地址没改或写错 | 核对 `web/index.html` 的 `GYM_API_BASE_URL` 与 Render 实际 URL，末尾要带 `/api` |
| 控制台 CORS 报错，POST 返回 403 | `GYM_FRONTEND_ORIGINS` 与页面 origin 不完全一致 | 必须是 `https://用户名.github.io`，无斜杠、无路径；改完在 Render 里 **Manual Deploy → Clear build cache & deploy** 或直接重启服务 |
| 访问后端返回 `Invalid host header` | `GYM_ALLOWED_HOSTS` 不含真实域名 | 追加 `xxx.onrender.com`（`*.onrender.com` 已在代码默认值里，一般不会遇到） |
| 登录提示"请重新登录"、刷新就退出 | Edge 阻止了第三方 Cookie（页面在 github.io，Cookie 来自 onrender.com） | Edge 设置 → Cookie 和网站权限 → 允许 `onrender.com`；或改用"允许所有 Cookie"。若仍不行，需要把登录改为 Authorization 令牌方案（我可以直接改代码） |
| `Table 'gym.account' doesn't exist` | 没导入 `deploy/tidb_schema.sql` | 重跑第 1.4 步 |
| 登录提示"账号或密码不正确" | 没导入 `deploy/tidb_seed.sql` | 重跑第 1.4 步第三条；或核对是否导入到 `gym` 库 |
| `Can't connect to MySQL server` / SSL 报错 | Host、端口、用户名或密码错；或把 `GYM_DB_SSL` 关掉了（TiDB 公网强制 TLS） | 保持 `GYM_DB_SSL=true`；密码重新 Generate 后填到 Render |
| 503 数据库暂时忙 | TiDB Starter 冷启动或限流 | 刷新重试；免费额度 5 GB 存储 / 5000 万 RU 每月 |
| Actions 报 `Get Pages site failed` | Pages 的 Source 没设成 GitHub Actions | Settings → Pages → Source 选 GitHub Actions 后重跑 workflow |
| Pages 404 | 仓库是 Private（免费账号不支持 Pages）或仓库名/分支不对 | 改为 Public；确认默认分支是 `main` |
| 中文显示成乱码 | 导入时没指定字符集 | 命令里保留 `--default-character-set=utf8mb4` |

## 7　注意事项

- 全部使用免费额度：Render 免费 Web Service（750 小时/月，15 分钟无请求休眠）、TiDB Cloud Starter、GitHub Pages，均不需要信用卡。
- 登录会话保存在 Render 进程内存里，服务休眠/重启后需要重新登录，已写入的会员、预约、缴费数据都在 TiDB，不会丢。
- 演示账号是固定密码且公网可访问，等于任何人知道地址都能登录。答辩结束后可在 TiDB 里把 `account` 的 `enabled` 置 0，或改 `pwd_hash`。
- 不要把 TiDB 密码写进任何提交到仓库的文件；它只存在于 Render 的环境变量里。`data/`、`python/`、`vendor/` 也继续保持在 `.gitignore` 里。
