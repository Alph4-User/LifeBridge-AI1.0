# LifeBridge AI | 湾区人生决策智能体
面向港校毕业生，比较留港、回深圳、跨境通勤三条路径。AI 不替用户决定人生。

## Local run
使用 Node.js 22.13+。先运行 `npm install` 安装依赖。`npm start` 后打开 http://localhost:3000；`npm test` 运行测试。

## 当前状态
可计算三种路径的现金流、通勤时间与偏好相对评分；支持手动导入知乎搜索 JSON，展示来源卡片，导出文本简报。默认数据为模拟假设。已接入知乎搜索 API。LLM 综合分析、官方政策验证、AI Works 部署仍待接通。没有云数据库。个人资料不会主动发送到外部服务。

## 限制与待核实
- 税费估算按单身、无专项附加扣除，公积金按最低 5%；一年模拟里的花红/加薪/失业率等参数见下方“数据从哪来”；跨境路径只算香港税，内地税收居民可能需补税。所有规则数字须每年复核。
- 政策规则是人工摘录的静态快照，政府域名不代表现行有效；冲突检测是关键词启发式，不是事实证明。
- 前端尚无自动化测试，每次发布前须本地 `npm run build` 并在手机上走一遍主流程。

## Vue 3 frontend (v0.2)
Node 22.13+，运行 `npm install && npm run build`，然后 `npm start`，打开 http://localhost:3001 。 For hot reload use `node server.js` in one terminal and `npm run dev` in another. Source components are in src/components; legacy public files are not used. API paths and payloads unchanged. Build and browser checks pending.

## 本地知乎 API 配置

如果没有 `.env`，运行 `(umask 077 && cp -n .env.example .env)`。在本地编辑器中填写 `ZHIHU_API_KEY`（知乎开放平台 Access Secret），保存后重启服务。`.env` 已被 Git 忽略。启动后访问 `http://localhost:3000/api/health`，其中 `zhihuConfigured` 为 `true` 表示服务端已读取配置。实际鉴权可通过页面上的实时搜索验证。

## 演示与部署设置
- 登录页“游客体验（免注册）”会创建一天有效的临时账号和示例档案，评委无需注册即可体验。
- 模拟器的“税费及扣款”默认按 `src/tax.mjs` 估算（香港薪俸税 + 强积金；深圳五险一金 + 个税），用户手改后不再覆盖。
- 部署在反向代理后面时设置 `TRUST_PROXY=1`，登录限流才会按真实用户 IP 计算。
- `LIFEBRIDGE_USER_RPM`：每个账号每分钟实时请求数（默认 6）；`LIFEBRIDGE_GLOBAL_RPM`：全站每分钟上游调用次数（默认 30，“问 AI”按实际搜索次数扣减），请按知乎实际额度设置。
- 换端口：`PORT=3001 npm start`，或在 `.env` 里写 `PORT=3001`。


## 一年模拟的数据从哪来

“看这一年怎么过”那张图里的每个数字都登记在 `src/sim-params.mjs`：值、发布机构、日期、链接，以及它是“公布数据”“规则/惯例”还是“我们的设定”。页面、模拟和测试都读这一份，不存在第二套。

- `GET /api/sim-params`：返回这份登记表（前端启动时读取，读不到就用打包进页面的那份）。
- `POST /api/sim-params/verify`（需登录，每次最多核对 8 项）：用全网搜索检查每个数字是否还能在原文里找到。只报告“找到 / 没找到 / 出错”，不会改任何数值。
- 更新数据：改 `SIM_ENTRIES` 里的 `value`、`source.date`，`npm test` 会检查每条公布数据都有链接、日期和可核对的关键词。

没有可靠统计的东西（旅行、回家、人情、聚餐）不进默认模型，由用户在“我的账本”里自己记。

## 近期新增
- `src/careers.json`：全站唯一职业列表，决策助手、职业规划、个人资料和后端时间线共用，增删职业只改这一处。
- 论坛（发现页）：按人群分圈子，可发帖（标题+正文）、回复、回复某条评论，显示昵称和“楼主”，支持“有用”点赞；旧库启动时自动迁移，旧回答会变成评论。
- 乔乔陪伴：完成时间线事项、发帖或回复后弹出鼓励和一句小鸡汤，完成事项时停留更久，可“再来一句”；时间线顶部有“今日一句”。
- 职业规划时间线改为横向圆点轨道，自动滚到“今天”。
- 游客账号过期自动清理，并按 IP 限制每小时游客创建数。
- 忘记密码：登录页点“忘记密码？”，输入邮箱收到重置链接（30 分钟内有效、一次性）。需在 `.env` 配置 `SMTP_*`（推荐 QQ/163 邮箱授权码）或 `RESEND_API_KEY`，并设置 `PUBLIC_URL`；未配置邮件时链接只打印在服务器日志。
