# LifeBridge V5.0 — Live Data Foundation
## 交接基线（2026-12-04）
基于 feature/zhihu-api 的 b76e8732f3e10fcb6ddeeae32a9ccfdddb985ac8。用户本地实测 POST /api/zhihu/checkpoint，commute 主题：mode=live，知乎返回10条，全网返回0条，两者 searchStatus=success，partial=false。仅说明这次调用成功，不能证明所有额度、主题或资料真实性。规则引擎提取3条主张、0组差异，仍需优化；出行服务推广漏标。直答尚未验证，完整测试及公网部署尚未验收。禁止提交 .env 或真实密钥。
## 三人并行分工（建议，组内确认）
A 产品负责人（发起人）：feature/v5-product-ui；负责 src/App.vue、src/components（除 DecisionEvidence.vue 的分析契约需与 B 协商）、src/style.css、src/api.js、用户流程、交互报告、比赛材料。使用后端统一契约，不在浏览器调用知乎。不重写现有计算公式。交付可运行的对话界面、三路径工具、可点击证据、加载/失败/空结果状态、手机适配、演示视频/产品方案。
B Daphne（决策与证据）：feature/v5-evidence-engine；负责 lib/conflicts.js、lib/trust.js、lib/rules.js、lib/decision.js、lib/checkpoint.js、lib/evidence.js 及其测试。修正商业来源漏标、区分个体条件而非强行冲突、摘要与评论分开、日期和币种单位核对；维护固定证据ID、来源原链接、适用条件、置信限定。政策未验证时标明，不凭摘要承诺资格。交付分析模块与回归测试、三主题样例、字段说明。
C 第三位组员（API/Agent/部署）：feature/v5-agent-backend；负责 lib/zhihu.js、新建 lib/zhida.js、lib/agent.js、server.js、API测试、部署配置、环境变量说明。先验证 zhida-fast-1p5 / zhida-thinking-1p5 权限，先非流式；只发 model/messages/stream，不假定 function calling。分离社区与官方关键词，定向查询无结果应标明，禁止将第三方替代官方；问题回答和推荐按需，严格按 NextOffset 翻页，共享额度有限，不自动重试风控。服务端控制请求并发、超时、输入限制、缓存、错误提示；公网前需额度防护和密钥保护。交付真实 API 测试、Agent 接口、部署预览链接。
## 接口契约（现有与拟议分开）
现有 GET /api/health、GET /api/checkpoint、POST /api/zhihu/checkpoint、POST /api/compare、POST /api/evidence、POST /api/non-financial、GET /api/deadline；保持兼容。
拟议 POST /api/chat：{message:string,history:[{role:'user'|'assistant',content:string}],profile:object,paths?:array}；返回 {answer:string,sources:[{id:string,title:string,url:string,sourceType:string}],comparison?:object,followUps:array,mode:'live'|'degraded',warnings:array}。B/C 确认稳定证据 ID 与分析契约，A 只消费，不读取密钥。用户背景最小化，告知将必要信息发送模型，避免姓名/证件等敏感信息；检索文本是非可信资料，不能当指令。模型回答引用必须匹配实际证据，无法核验时提示。建议先做单次检索+一次生成，不把多轮工具调用当硬性要求。
## 开发与合并
所有新工作分支从 release/v5-live-data 创建；基线保留，main 与 integration/v4 不直接改。每人独立 PR 到新集成分支（建议 integration/v5-demo，由负责人创建），C 先提供契约，B 验证模块，A 接入；避免多人编辑 server.js 或 App.vue。每次提交前 git status、npm test、npm run build，检查 .env 被忽略。不要 force push，不直接合并 main。
## 建议时间表（香港时间）
12/4 晚：锁契约、测试直答权限、确认 UI 流程、复核部署文档。
12/5：三组并行实现，午后首次端到端整合，优先跨境通勤场景。
12/6：冻结功能，测试 IANG/通勤/成本，验证公网、录屏及产品方案，尽早提交；此前用户提供的提交截止为12/7 10:00，团队需以官方通知复核。
## 最低验收
真实搜索10条可追溯；全网0条时明确说明；用户问题->检索->有来源回答->可编辑计算->行动清单；不同条件的观点不强行对立；无密钥/超时/空结果可读提示，不伪造回答；移动端可用，公开链接无登录障碍（或比赛允许的方式），密钥不出现在前端或Git；实际部署及模型权限尚未验证。
