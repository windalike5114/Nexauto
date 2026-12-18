# 车型 API Turnstile 与滑动窗口保护

本任务以原有按需读取和车型选择为基础追加保护，不修改库存、订单、适配关系或支付。既有 Cloudflare 源站校验、跨站请求限制及跨车型共享配额继续保留。

## 接口契约

`/api/vehicles/makes` 不消耗限额；`models`、`years`、`applications` 各自按真实客户端 IP 使用 30 次/60 秒滑动窗口。兼容 `catalog` 路由按照查询层级共享对应窗口，不能通过旧地址绕过。所有车型响应采用 `{ok:true,data:...}` 或 `{ok:false,error:{code,message}}`，前端及保存车型恢复调用方已同步更新。

applications 使用 `x-turnstile-token` 请求头。兼容手工验收的单个 `token` query 参数；重复 token、冲突 header/query、空白或超过 2048 字符均拒绝。生产前端始终用 header，避免令牌进入 URL 日志。无效令牌返回 403 / INVALID_TOKEN，超限返回 429 / RATE_LIMITED 和 Retry-After；依赖故障返回 503 / SECURITY_UNAVAILABLE，禁止退化为无保护访问。

Cloudflare siteverify 位于 `src/infrastructure/ratelimit`，检查 success、精确 hostname、固定 action `vehicle_applications` 及绑定 make/model/year 的 cData。每次真正发起 applications 请求均新建 challenge；重试也获取新令牌，供应商拒绝重放。前端缓存和并发请求去重继续保留。Managed widget 通常不显示交互，风险较高时允许 Cloudflare 展示验证，不能保证所有设备永远无交互。

Redis 使用单条 Lua EVAL、Redis TIME 和有序集合实现原子滑动窗口，窗口键只包含带服务端密钥的 IP 摘要及端点，过期 60 秒。限制在读取缓存/数据库及调用 siteverify 之前执行。只有源站证明验证通过时才使用 CF-Connecting-IP，否则采用平台覆盖的单个 X-Forwarded-For；不信任客户端伪造的代理链。没有添加项目依赖或进程内生产计数器。

## 环境配置与接入

现有 widget site key：`0x4AAAAAAFq2aYhhKc6hrA8u`。账户与密钥恢复经过用户逐项确认，Wrangler 4.155.0 安装在项目外。widget 保留 Managed / no_clearance 及 localhost、127.0.0.1、主域名，并补入 www；没有创建替代 widget，没有打印或提交 secret。

本机忽略文件 `.env.vehicle-security.local` 保存 `NEXT_PUBLIC_TURNSTILE_SITE_KEY`、`TURNSTILE_SECRET`、`TURNSTILE_HOSTNAMES`、`UPSTASH_REDIS_REST_URL` 和 `UPSTASH_REDIS_REST_TOKEN`。生产 hostname 只允许两个正式域名，不包含回环地址。生产拒绝官方 dummy secret。测试环境可在明确回环且非 production 时使用官方测试密钥，测试例外不会接受生产请求。

生产 Upstash 资源 `nexauto-vehicle-security`（`store_LtKLpaHi5vD381FJ`）已通过 Vercel Marketplace Free 计划创建并连接本项目。创建参数明确 autoUpgrade=false、prodPack=false、eviction=false，实时检查计划为 Free、状态 available，真实 Lua 探测通过。Vercel 注入的 KV_REST_API_URL / KV_REST_API_TOKEN 与直接配置的 UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN 均支持。单独三天到期的匿名 Redis 仅供合成验收，禁止用于生产。

## 发布前验收证据

输出目录：`outputs/vehicle-api-security-20261029/`，包含本轮七项门禁日志：703/703 测试、677 个架构文件零违规、类型/lint/构建全部通过；领域覆盖率行/分支/函数 95.62/92.18/96.79%，应用层 99.20/95.62/99.56%。

TC-1、TC-3 在实际 Next 服务与真实 Cloudflare secret 上返回 403 / INVALID_TOKEN。TC-2 使用真实 widget 的桌面及移动布局选车请求成功；相同令牌再次请求返回 403 / INVALID_TOKEN。TC-4 使用实际 HTTP 适配器、真实 Redis 和官方 Cloudflare 测试密钥，在 13.6 秒内前 30 次 200、第 31 次 429、Retry-After=48；额外双实例 60 并发验证恰好放行 30。TC-6 实际 Next makes 连续 50 次均为 200。TC-5/TC-7 已在实际构建上完成品牌、车型、年份、配置到配件列表，最终页面展示 6 个合成商品且无适配读取错误。浏览器移动布局断点实际报告 viewport 614 CSS px（文档宽 599），不冒充 390 px 或真机验收；已恢复临时视口设置。上线后证据仍待补充。

本地浏览器使用独立 PostgreSQL 中的合成车型和商品；桥接器补齐测试需要的 PostgREST 嵌套关系，未放宽生产查询或权限。生产真实密钥同步及新版本提升仍需执行；本文件初始记录不表示新保护已经在正式域名启用。

## 发布与回滚

1. 确认 Vercel 正式项目的 Turnstile 三个变量和持久 Redis 配置，密钥经 stdin 写入平台，不能出现在命令参数、日志、聊天或发布包中。
2. 只从不含 .env、输出证据、测试数据库、node_modules 的独立源码目录创建 production 候选，保持源站限制；核对远程源码哈希。
3. 候选通过后提升正式别名，再在正式域名验证无 token/无效 token 拒绝、真实浏览器选车、makes 不限额及 30/min 限额，记录真实结果。测试须避免占满正常访客所用 IP 的窗口。
4. 出现问题时回滚到上一个兼容 B4/B7 的正式部署 `dpl_7YKX6CE3mjicNTi7K5juvtoBxkh3`。该版本不依赖新增 Turnstile/Redis 变量。保留新资源和证据以便排查；不删除库存账、修改订单或回放数据库迁移。本任务没有数据库迁移。
5. 本任务独立提交基于当前工作区快照保存；主工作区原有未提交修改和暂存区不得重置。回退本任务时应使用任务提交的逆向补丁，不得把整个项目 reset 到旧 HEAD。

## 正式发布结果（替代上文初始待发布状态）

用户批准同步并发布后，三个 Turnstile 生产变量已通过标准输入写入 Vercel，secret 使用敏感变量保存。2026-10-29 10:42 UTC，候选 `dpl_Beb4U3A9RHvFdaLPML9fGZoUCpML` 已提升到 nexautoparts.co.nz 和 www.nexautoparts.co.nz。远程 1641 个上传文件的 SHA1 全部与独立发布目录一致，候选 10 项及提升后两个域名 8 项基础检查通过；发布后重新核对 1209 个运行源码、配置、静态和数据文件，无漂移。

正式域名缺失或无效 token 均返回 403 / INVALID_TOKEN；makes 连续 50 次全为 200。models 和 years 在各自窗口内前 30 次均为 200，第 31 次为 429，并分别带 Retry-After=27/30。applications 独立窗口的前 30 次无效 token 请求为 403，第 31 次为 429，Retry-After=41。生产限流突发使用保留的合成 IP 及合法源站证明，不占用真实访客窗口。生产 applications 突发没有声称使用 30 个真人 token；有效 token 前 30 次 200、第 31 次 429 的完整组合已在上述本地实际 HTTP、真实 Redis、官方测试模式验收中通过。

正式站真实 Managed widget 已完成 HONDA → CIVIC → 2015 → 六个版本配置的桌面验证；随后在实际 390 CSS px 视口（文档宽 375）切换 2014 取得新的验证并读到配置，再恢复草稿 2015。没有手动点击验证码，没有点击保存车型或修改购物车。该正式站手机视口结果补足上述本地 614 px 记录的限制；未声称真机测试。源站直连、伪造代理头仍返回 403，未签名支付回调返回 400，未授权库存监控返回 401。

本轮代码提交为 `9670223b12d1709979cd386766f05cb932b9f0b1`，分支 `codex/vehicle-api-security-20261029`，基于单独保存的工作区快照；原主分支 HEAD、暂存区及既有修改保持原样，没有推送。最终证据汇总在 `outputs/vehicle-api-security-20261029/summary.json`。回滚目标仍为上述兼容部署；本任务没有数据库迁移、业务数据写入或真实支付。

Vercel CLI 65.7.0 已以 windalike5104-3042 登录，既有用户级 Vercel 插件可用。共享 MCP 地址 https://mcp.vercel.com 已配置启用，但两次 OAuth 回调超时，当前尚未认证，也未执行 MCP list_teams；发布通过已认证 CLI 完成。依照官方 get-started.md 的 “pause for the user to complete OAuth” 要求，MCP 认证保留为人工步骤，不表示整个 agent setup 已全部完成。
