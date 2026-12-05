# AI Works 部署核验
核验日期：2026-12-03。目标：Alph4-User/LifeBridge-AI，design/frontend-v2。
状态：官方 helper 协议已取得；尚未完成本项目探测、构建、归档或云端验证。本文不代表已可部署。

## 依据
已读取用户提供的 ai-works-dependencies.md、ai-works.md、ai-works-http.md、hackathon.md、http-api.md。
部署协议依据为官方 zhihu-ai-works-deploy-helper 1.2.2 的 SKILL.md、references/protocol.md、references/platform-contract.md 及配套 schema/生成器；不得手写猜测 manifest。
官方元数据：https://openapi.zhihu.com/aiworks/publish_config/skill
本次返回版本 1.2.2，包大小 141653 字节，SHA-256：
0d4c1c8220ec0b7ab4d8fa2d57e91541dbccf152070efbc47f4e50a581fa5634
下载地址：https://zhstatic.zhihu.com/skill/application/9949-261123/zhihu-ai-works-deploy-helper_v1.2.2.zip
大小、哈希、ZIP 路径、重复项、符号链接及展开大小检查通过。工具包取得与检查不代表已安装或已对项目执行成功。

## 项目现状
package.json：Vue ^3.5.0、Vite ^6.0.0、Node >=18，npm run build 输出按现有配置待复检；npm start 为 npm run build && node server.js。
server.js：提供 /api/health、/api/compare、/api/evidence，并托管 dist/index.html 和 assets；当前为 offline-import，不是已接入知乎的在线 AI。
服务监听 0.0.0.0，PORT 默认 3000；helper 要求默认 9000，后续需修改并验证。engines >=18 不等于唯一 Node 主版本，应以探测结果为准，不凭 README 擅自选 22。
后端托管 HTML 的关联需按 helper 规则记录源码证据；不能仅看到 dist 就将工程当纯静态。

## 已确认的交付约束
- helper 独立运行，不要求 MCP；工程探测、运行时生成、描述符生成、校验、归档必须使用同一版本。
- npm 与 package-lock.json 为交付输入。正式安装、构建、生产依赖整理和函数部署由远端 CustomSteps 完成；本地测试不能替代远端构建。
- Node HTTP 服务端口 9000，监听 0.0.0.0；根 scf_bootstrap 使用 LF 和 0755，启动行为由计划 RuntimeLaunch 决定。
- 后端需要根 cloudbaserc.json；支持的协议运行时为 Nodejs16.13、18.15、20.19、22.21、24.11，按探测主版本向上映射。未唯一声明时 helper 回退 20 并警告，不能声称这是平台唯一支持版本。
- 纯静态只生成前端输入，禁止后端 cloudbaserc.json。本项目分类需完整源码探测确定。
- 描述符由工具生成到 _tmp，SchemaVersion 取工具内部常量。CustomSteps 为 Name/Command 对象数组，不是字符串列表。
- ZIP 使用单一项目目录前缀；排除依赖、VCS、密钥、本地生成目录等，归档后再次检查。100 MiB 是 helper 下载包限制、200 MiB 是其展开限制，均不能推导为作品 ZIP 上限。
- blocked 或含 error finding 的计划不得生成或复用 ZIP；源码或配置变化后须重新探测和生成。
- AI Works 要求可 iframe 内嵌；有效防内嵌限制会阻断打包，移除须先明确说明影响并取得授权。
- helper 可能注入官方事件桥及构建脚本；应在隔离交付副本生成并审查差异，不能把“无埋点”作为默认承诺。

## 关键架构约束：服务端密钥
helper 1.2.2 明确仅支持运行时 PORT、HOST、HOSTNAME、NITRO_HOST、NITRO_PORT；AIWORKS_EVENT_TRACKING_TICKET 仅为受管构建变量。
其他 process.env 读取会触发 E_USER_ENVIRONMENT_VARIABLE_UNSUPPORTED 并阻断。
因此，之前“把 Access Secret 配到 AI Works 服务端环境变量”的设想尚不可用。禁止把 Access Secret、OAuth Token 或模型密钥固化进源码或 ZIP，也禁止放入 VITE_*。
可行方向待确认：使用具有安全密钥注入能力的独立后端，由 AI Works 前端调用；或取得官方对安全运行时注入的新契约。独立后端的地址、鉴权、跨域、额度与数据边界未确认前不得猜测。
现有离线导入可保留并明确标识，不能冒充真实知乎检索或 AI 输出。

## 开放 API 与项目管理接口
内容 API 基址为 https://developer.zhihu.com：
- GET /api/v1/content/zhihu_search，Query 必填，Count 最大 10。
- GET /api/v1/content/global_search，Count 最大 20。
- POST /v1/chat/completions，仅保证 model/messages/stream；模型授权以租户实际为准。
- 知识库检索 POST /api/v1/knowledge/search；不能将摘要称作全文。
鉴权为 Bearer Access Secret 与秒级 X-Request-Timestamp，均仅由安全后端持有。
搜索响应使用 Code/Message/Data，不能与项目 API 的 status 或部署 API 的 code 混用。
直答支持 SSE、心跳、[DONE] 和流内错误；这不证明 AI Works 转发链路支持 SSE，仍需端到端验证。

项目管理默认基址 https://openapi.zhihu.com，CLI http request 自动鉴权；不另建密钥存储。
源码上传前需 precheck；额度以返回值为准。uploader 至少 0.2.0rc2，并确认 upload_object 的 scene_name、template_name、calculate_md5 能力。
上传完成保留 media_key 和最终 ZIP MD5；部署任务使用稳定 request_id，不因结果未知重复创建。
任务结果仅按匹配任务 ID 的 body.data.status.code 判断；success 才是完成。预览链接交由用户打开。
草稿保存、预览部署与正式发布是不同动作。本次不创建部署任务、不上传源码、不正式发布；正式发布始终需要对最终草稿的单独授权。

## 后续阶段与验收
1. 完整取得分支源码、仓库指引及 V3.0 原始需求，固定基线；审查依赖及脚本。
2. 使用 helper 完整 detection/protocol/remediation/schema 探测隔离副本；修复端口、启动构建边界、HTML 关联等明确问题，记录 findings。
3. 在不引入秘密的前提下实现 V3.0 页面、问卷、三路径比较、实时模拟、引用证据、行动清单与导出；量化模型保留并验证。
4. 在线 AI 在安全后端方案确认后接入；处理空结果、额度耗尽、取消及流内失败，演示数据明确标识。
5. 通过相关测试与构建后，从头执行 helper 生成、完整校验和归档；审查最终 ZIP 敏感文件与目录。
6. 仅在授权范围内进入上传/预览；用户体验验证后再单独讨论正式发布。
尚未确认：作品包大小上限、超时/并发/网络出口、SSE 代理、安全后端及密钥注入方案、实际云端兼容性。

## 赛事约束
hackathon.md 列明网页需公网可操作 Demo 和产品说明计划书，登录作品需测试账号；OAuth 为推荐项而非所有作品必选。
私有仓库无需为参赛擅自公开；代码开源链接属于选交材料。赛程和资格以官方活动页面及后续通知为准，不以缓存文档替代实时确认。
禁止泄露密钥、未授权爬取或把 mock 验证声称为最终交付。
