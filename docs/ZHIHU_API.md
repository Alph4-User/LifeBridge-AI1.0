# 知乎搜索集成（开发阶段）
依据用户提供的知乎开放平台 HTTP API 文档（用户于 2026-12-04 提供完整文档）：GET /api/v1/content/zhihu_search（Count 最大10）及 global_search（最大20），Bearer Access Secret + 秒级 X-Request-Timestamp，Code=0 且 Data.Items。
使用 Node 22。复制 .env.example 为 .env 并填写 ZHIHU_API_KEY，勿分享或提交。npm install && npm test && npm start。Node 22 自动读取 .env；旧 Node 需自行设置进程环境变量。
GET /api/health 返回 zhihuConfigured（仅表示有配置，不代表鉴权成功）。POST /api/zhihu/checkpoint 接受 name identity/tax/commute、可选 graduationDate 和 query。默认预设关键词；毕业日期仅本地用于规则匹配。页面在经验区点击实时搜索。默认本机监听；公开部署前需要认证、额度限制和滥用防护。当前进程全局每分钟6次搜索请求，每次最多调用两个上游。失败明确标示；离线数据需要用户主动选择。未接 LLM。
真实 API 调用需要本地 Access Secret，本次未执行。
站内默认10条，不按点赞排序；客户端支持 SortBy。全网10条，按主题指定官方/交通机构域名 Filter，SearchDB=all；没有结果不自动扩大范围。保留 UTM 原链接、搜索标识、作者与评论字段；评论不是正文证据，权威等级不是事实验证。接口错误按 10001/20001/30001/90001 映射。跨源去重忽略 UTM 参数但保留原始展示链接。真实调用和完整构建仍待验收。
