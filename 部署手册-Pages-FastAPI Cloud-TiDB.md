# 部署手册：GitHub Pages（前端）+ FastAPI Cloud（后端）+ TiDB Cloud（数据库）

面向本机 `C:\Users\20117\Desktop\软件设计\GymSystem`，浏览器统一用 Microsoft Edge。
目标地址：前端 `https://<你的GitHub用户名>.github.io/GymSystem/`，后端 `https://<app名>.fastapicloud.dev`。

> **当前部署状态（2026-12-29 已完成）**
> 前端 `https://shen918.github.io/GymSystem/`，后端 `https://gym-system-api.fastapicloud.dev`（App ID `20b77dee-7ab7-47cb-be6a-0942f8c9d9cc`，已与本地目录绑定，9 个环境变量已写入）。
> 已验证：`/openapi.json` 200、`admin` 登录返回“管理员”、`/api/state` 返回 5 个账号 / 41 个课次 / 1 条预约，跨域预检 `Access-Control-Allow-Credentials: true`，Cookie 为 `SameSite=None; Secure`。
> 以后改了代码只需在项目目录执行一次 `fastapi deploy`（CLI 已装在 `C:\Users\20117\.local\bin`）。

## 0　现状与本次改动

| 项 | 状态 |
|---|---|
| TiDB Cloud 集群 | **已建好并已导入数据**（`deploy/导入到TiDB.bat` 里已内置 Host / 用户 / 密码，集群在 ap-northeast-1）。第 1 节只需核对。 |
| 云库表结构 + 演示数据 | `deploy/tidb_schema.sql`、`deploy/tidb_seed.sql`（5 个账号 + 10 天课表 + 演示记录，可重复执行） |
| 后端入口 | 新增 `main.py`（转出 `api.py` 的 `app`）、`.python-version`（3.12），供 FastAPI Cloud 自动识别 |
| 依赖 | `requirements.txt` 改为 `fastapi[standard]==0.115.12`（含部署 CLI），并保留 `cryptography` |
| 忽略 | `.gitignore` 增加 `.venv/`、`.fastapicloud/`，避免把虚拟环境和本地部署配置传上去 |
| 原 Render 配置 | `render.yaml` 保留作备选方案，本次不使用 |

> 关键前提：FastAPI Cloud 只跑后端进程，数据库仍在 TiDB Cloud；登录账号来自 `deploy/tidb_seed.sql`，没导入就登不进去。

## 1　TiDB Cloud（核对，已完成）

1. Edge 打开 `https://tidbcloud.com`，进入 `gym` 集群 → **Connect**，核对 Host（`gateway01.ap-northeast-1.prod.aws.tidbcloud.com`）、Port `4000`、User（`VnenPDq4J6FUeSb.root`）。
2. 若想重导或换集群：双击 `deploy\导入到TiDB.bat`，三次回车使用内置参数；最后一行输出 `accounts=5  sessions=41  faqs=6` 即正常。
3. 密码只在本机 bat 里，**不提交仓库、不贴到聊天里**；后面要填进 FastAPI Cloud 的环境变量。

## 2　GitHub（仓库 + Pages）

1. Edge → `https://github.com/new` → 名称 `GymSystem` → **Public**（免费账号 Pages 只支持公开库）→ Create。
2. cmd 推送：

```bat
cd /d "C:\Users\20117\Desktop\软件设计\GymSystem"
git config user.name "你的名字"
git config user.email "你的邮箱"
git add -A
git commit -m "feat: 健身俱乐部管理系统，Pages 前端 + FastAPI Cloud 后端"
git remote add origin https://github.com/你的用户名/GymSystem.git
git push -u origin main
```

   首次 push 会弹授权：**Sign in with your browser** → Edge 登录 → Authorize。
   推之前 `git status --short` 复核：`python/`、`vendor/`、`data/`、`deploy/*.bat` 都不应出现。
3. 仓库 **Settings → Pages → Source 选 GitHub Actions**（不要选 Deploy from a branch）→ **Actions** 里等 `Deploy GymSystem Pages` 绿勾，地址 `https://<用户名>.github.io/GymSystem/`。此时打开会卡在"正在连接系统…"，正常。

## 3　FastAPI Cloud（后端，替代 Render）

FastAPI Cloud 是 FastAPI 官方团队的托管平台，用命令行 `fastapi deploy` 上传目录即部署，自动给你 HTTPS 域名；应用代码、依赖、入口都由平台检测。

1. **装 uv**（只需一次）。打开 PowerShell：

```powershell
powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"
```

   重开一个 PowerShell 窗口，确认 `uv --version` 有输出。
2. **第一次部署**（在项目目录，用 `uvx` 临时拉起 CLI，不污染项目环境）：

```powershell
cd "C:\Users\20117\Desktop\软件设计\GymSystem"
uvx --from "fastapi[standard]" fastapi deploy
```

   终端会提示登录，Edge 自动打开 FastAPI Cloud 的认证页：注册/登录（GitHub、Google 或邮箱均可）→ 授权 CLI。
   回到终端依次选择：Team（默认个人）→ **Create a new app** → 应用名填 `gym-system-api`（全球唯一；被占用就改 `gym-system-api-<你的拼音>`）。
   成功后打印 `✅ Deployment successful` 和 `Your app is ready at https://<app名>.fastapicloud.dev`，例如 `https://gym-system-api.fastapicloud.dev`。首次部署还会在项目里生成 `.fastapicloud/`（本地绑定信息，已加入 .gitignore）。
3. **配置环境变量**（连 TiDB、放行 Pages 域名）。仍在项目目录执行：

```powershell
$cli = { uvx --from "fastapi[standard]" fastapi cloud env set @args }
& $cli GYM_DB_HOST "gateway01.ap-northeast-1.prod.aws.tidbcloud.com"
& $cli GYM_DB_PORT "4000"
& $cli GYM_DB_NAME "gym"
& $cli GYM_DB_USER "VnenPDq4J6FUeSb.root"
& $cli --secret GYM_DB_PASSWORD "把 bat 里的密码粘在这里"
& $cli GYM_DB_SSL "true"
& $cli GYM_FRONTEND_ORIGINS "https://你的用户名.github.io"
& $cli GYM_ALLOWED_HOSTS "gym-system-api.fastapicloud.dev"
& $cli GYM_COOKIE_SECURE "true"
```

   也可以完全在浏览器里做：Edge 打开 FastAPI Cloud **Dashboard → Apps → 选你的应用 → Environment Variables**，逐条 New Variable，密码那条勾选 Secret（创建后不可再查看）。
4. **重新部署让变量生效**：

```powershell
uvx --from "fastapi[standard]" fastapi deploy
```

5. **验证后端**：Edge 打开
   - `https://gym-system-api.fastapicloud.dev/openapi.json` → 返回 JSON 即服务在跑
   - `https://gym-system-api.fastapicloud.dev/docs` → 能看到接口文档
   这两个地址不需要登录；若报 `Invalid host header`，说明第 3.3 步的 `GYM_ALLOWED_HOSTS` 没写对。

> 应用名与域名必须一致：域名是 `https://<app名>.fastapicloud.dev`，`GYM_ALLOWED_HOSTS` 与第 4 步的前端 API 地址都要用它。

## 4　把前端指到真实后端

1. Edge 打开仓库 → `web/index.html` → 铅笔编辑 → 把
   `window.GYM_API_BASE_URL=window.GYM_API_BASE_URL||'https://gym-system-api.onrender.com/api';`
   改成 `window.GYM_API_BASE_URL=window.GYM_API_BASE_URL||'https://gym-system-api.fastapicloud.dev/api';`（用你第 3 步实际拿到的域名，末尾保留 `/api`）→ **Commit changes**。
2. 等 Actions 的 Pages 重新部署绿勾，刷新 `https://<用户名>.github.io/GymSystem/`。

## 5　验收清单

1. `admin / Gym12345` 登录 → 人员管理、课程排期、缴费与支出、经营统计。
2. 退出 → `member / Gym12345` → 会员卡（30 天卡 199 元模拟支付）→ 课程预约 → 打卡 → 我的预约。
3. 退出 → `member2 / Gym12345` → AI 健身助手（画像、推荐理由、智能客服）。
4. 退出 → `coach / Gym12345` → 学员预约 → 选昨天那节课 → 登记指导。
5. 刷新仍是登录态；F12 → Network 里请求都指向 `*.fastapicloud.dev`、状态 200。
6. 空闲一段时间后首次访问稍慢（平台默认缩容到零，冷启动），属正常。

## 6　排错对照表

| 现象 | 原因 | 处理 |
|---|---|---|
| `fastapi deploy` 提示找不到应用 | 根目录没有 `main.py`/`app.py`，或 `app` 变量名不对 | 本仓库已有 `main.py`（`from api import app`）；仍失败就在 `pyproject.toml` 里写 `[tool.fastapi] entrypoint = "api:app"` |
| 部署报 `App not found` | 登录账号与创建应用的账号不一致，或应用被删 | 终端执行 `uvx --from "fastapi[standard]" fastapi unlink` 后重新部署 |
| 页面停在"正在连接系统…"/`Failed to fetch` | 前端 API 地址没改或写错 | 核对 `web/index.html`，末尾要 `/api`，域名用 `fastapicloud.dev` |
| CORS 报错、POST 返回 403 | `GYM_FRONTEND_ORIGINS` 与页面 origin 不一致 | 必须是 `https://用户名.github.io`（无斜杠、无路径） |
| 后端返回 `Invalid host header` | `GYM_ALLOWED_HOSTS` 未包含 `xxx.fastapicloud.dev` | 补上并重新部署 |
| 登录后刷新就掉线 | Edge 阻止第三方 Cookie（页面在 github.io，Cookie 来自 fastapicloud.dev） | Edge 设置 → Cookie 和网站权限 → 允许 `fastapicloud.dev` |
| `Table 'gym.account' doesn't exist` | 云库没导入表结构 | 重跑 `deploy\导入到TiDB.bat` |
| 登录提示账号或密码不正确 | 没导入演示数据，或导入到了别的库 | 同上，确认输出 `accounts=5` |
| `Can't connect to MySQL server` / SSL 报错 | Host、端口、账号或密码错；或 `GYM_DB_SSL` 被关掉（TiDB 公网强制 TLS） | 保持 `GYM_DB_SSL=true`；密码重新填 |
| 503 数据库暂时忙 | TiDB Starter 冷启动或限流 | 刷新重试 |
| Actions 报 `Get Pages site failed` | Pages 的 Source 没设成 GitHub Actions | Settings → Pages → Source 改回 GitHub Actions 后重跑 |

## 7　注意事项

- 上传范围：`fastapi deploy` 遵守 `.gitignore`，`python/`、`vendor/`、`data/`、`.venv/`、`.fastapicloud/`、`deploy/导入到TiDB.bat` 都不会上传。
- 会话在应用进程内存里：平台缩容到零或重新部署后需要重新登录，业务数据都在 TiDB 不受影响。
- 资费以控制台为准：注册后在 Dashboard 看当前套餐与用量，避免超限。
- 演示账号是固定密码且公网可见，答辩后可在 TiDB 里把 `account.enabled` 置 0。
- `render.yaml` 已不再使用；若哪天想换回 Render，第 3 节整套换成 Render Blueprint（原配置仍可用），只需把 `web/index.html` 的 API 地址改成 `https://xxx.onrender.com/api`。
