# B3 权限、入口与共享额度（2026-10-28）

本地实施与隔离数据库验收已完成。用户随后明确授权继续处理 B3 未完成项，已应用生产权限迁移、发布 B3 固定快照并轮换平台绕过凭据；没有创建订单或付款。用户亲自填写并启用 Cloudflare 规则后，正式应用入口的源站验证也已发布并复验。用户提供两个告警邮箱后，每日巡检和测试邮件投递已完成；自动定时首次触发、分钟级独立监测及长期观测仍未闭环，因此 B3 不标记为整体关闭。最终生产内容不含 B4；此前短暂误上线和回退事件保留在下文。

## 实施范围

- 三个旧车型导航接口改为薄路由，经 interface 的 zod 输入/输出边界、application 查询及集中 DI；重复、未知、缺失和编码异常参数在读取仓储前拒绝。
- 提取目录页面额度政策，保留 SSR/RSC/prefetch 在会话和业务缓存读取前检查的顺序。购物车、结算、账户和回调继续豁免目录额度。
- 新增生产部署域名入口政策：正式域名正常处理；其他域名的页面重定向到正式域名，API 拒绝。只对登记的精确路径和方法保留 OAuth、Stripe、Resend 与恢复接口，其原有认证继续执行。签名诊断仅允许目录路径，后续仍消费额度。
- 数据库额度适配器增加可注入传输及配置，用于故障验收；生产默认装配和密钥读取方式不变。
- 增量迁移草案撤销 6 个目录对象对 PUBLIC/anon/authenticated 的表级和独立列级权限，保留 service_role SELECT；固定 3 个内部函数的 search_path 为 pg_catalog, public, pg_temp。迁移校验既有函数体摘要，不重写函数体、不修复迁移历史。

迁移文件：`supabase/migrations/20261028034803_b3_catalogue_least_privilege_and_internal_function_paths.sql`。已于 2026-10-28T03:48Z 单独应用，文件名与新增登记 20261028034803 对齐；原 20261029 登记保留，未修复历史或全量 db push。复核 6 对象表级/列级公开权限均为 false，service_role SELECT 保留；3 函数体摘要不变，search_path 已固定，安全建议中的 3 项可变 search_path 告警已消失。

## 隔离数据库实证

从只读生产系统目录重建空结构：59 表、4 视图、19 函数、37 策略、14 触发器和独立索引；不复制生产业务行。测试仅连接 127.0.0.1:55437 的 nexauto_b3_isolated，使用合成用户、订单、邮件和事件。

官方 EDB PostgreSQL Windows 17.11 二进制运行隔离集群，生产为 17.6；同主版本测试不等于完整 Supabase Auth/PostgREST/JWT 验收。压缩包 SHA256：`4b8db0930c38f6ef845db919551dedda3b6b845aeb0927b3d79a6e8e9e4537cf`。

36/36 检查通过，包括：迁移重复执行；独立列授权撤销；服务权限保留；19 个函数体不变；临时同名表无法截获 webhook/email 写入；合成 A/B 地址和车辆隔离；私有订单对象 ACL/RLS；独立 Node/psql 进程并发 96 次允许 90/拒绝 6、26 新车型允许 24/拒绝 2；拒绝不部分消费；换 cookie 仍受网络限制；每日 80 上限与窗口对齐；每次机会清理至多 100 条，合成业务记录不变。

`npm run test:security:postgres` 是显式隔离验收命令，不纳入无需数据库的默认测试。重跑前启动上述专用集群，用 `python -X utf8 scripts/security/build-isolated-b3-schema.py` 生成空结构，再仅重建专用测试数据库并用 psql 加载 `outputs/b3-security-20261028/isolated-schema.sql`。脚本禁止远程目标，不加载 .env。结果写入 `isolated-postgres-verification.json`。

## A13–A24 的实际边界

| 项目 | 本轮证据及剩余条件 |
|---|---|
| A13 | 隔离迁移、拒绝及生产应用后复核均通过 |
| A14 | 隔离数据库私有订单/地址/车辆通过；真实 Auth A/B 的 14 项 JWT/HTTP、跨账号删除和后台拒绝通过；未以真实订单演练认领。临时账号及资料全部清理，未发邮件 |
| A15 | 生产只读确认全部表启用 RLS、没有 GraphQL 扩展、Storage 桶为 0；补验两个历史 Excel 下载为 404、三个旧导出参数为 400；仍需候选环境全面出口验收 |
| A16 | 新旧导航边界负例通过；全量既有安全测试纳入 verify |
| A17 | 两个独立进程访问实际隔离 PostgreSQL 并发通过 |
| A18 | 重复车型、换会话、每日上限、固定窗口对齐通过；新增本机 HTTP→守卫→实际 PostgreSQL 验证，真实分钟跨界 429→200、换/伪造 Cookie 仍受网络限制，10/10；未实测跨 15 分钟及 UTC 日边界 |
| A19 | 既有签名/身份测试及新诊断签名约束通过；平台实际覆盖头配置仍需核对 |
| A20 | 页面政策及守卫顺序通过；正式环境 6 项暖页面/RSC/prefetch/购物车/结算检查通过，4 次页面请求均返回额度头，豁免路由不带额度头 |
| A21 | 存储故障、缺配置、畸形结果失败关闭为 503，Retry-After 与超额行为测试通过；未向生产注入故障 |
| A22 | 最终远端 826 源文件哈希、候选 10 项、发布后 17 项验证通过；正式域名保留 Host/SNI 直连应用请求，无凭据/伪造头为 403，有效凭据对照为 200，正常 Cloudflare 页面为 200。更新盘点 89 部署、5 别名、3 项目域名，94 入口/188 项全部通过；精确机器回调继续认证 |
| A23 | 已通过受限 API 轮换项目绕过凭据；旧值返回 302 平台认证，新值进入应用返回 308，配置只剩替代值。没有输出或落盘原值，仅保留不可逆指纹；源码及本地环境没有额外消费者 |
| A24 | 有界清理通过；每日巡检已发布，授权的两个邮箱测试邮件回报 delivered，去重和首次正常巡检通过；当前汇总积压和锁等待均为 0。自动任务首次执行、分钟级独立监测、长期 TTL/SLO 及共用网络误伤仍待运行验证 |

Vercel 盘点中的 `nexauto-neon.vercel.app` 也登记为项目域名，不能假定其受到预览保护。当前 ssoProtection 为 all_except_custom_domains，绕过令牌数为 1。发布前还需核对正式 OAuth 回跳地址、机器回调及恢复任务，并验证旧部署保护。目录正向生产 HTTP 压测会写额度计数，本轮未执行。

上述 6 对象多余 DML 和 3 函数 search_path 已修复。缺少 BENDIX_SWIFT_DB1117_CROSSCHECK_2026 来源登记延续为已有数据缺口，未借安全迁移补写目录。

## 已发布快照与源站后续

首轮 B3 部署为 `dpl_EwXCs61iDrJJLw48NNWdrAiRxgmE`，不可变 URL 为 `nexauto-1tpqrc948-windalike5104-3042s-projects.vercel.app`。从固定 B3 源码清单生成候选，824 个文件，102821257 字节，排除环境文件、历史缓存和临时备份；未混入后续 B4。发布前正式域名仍指向已知基线，确认无漂移才执行 promote。安全迁移不自动回退宽授权。

当前生产为源站补充部署 `dpl_4nKjm5R1SLhcpuZVJt6raUG8gTfz`，URL `nexauto-2vo28u2e5-windalike5104-3042s-projects.vercel.app`，2026-10-28T06:08:30Z 完成验证。以首轮 B3 不变快照为底，仅覆盖 domain/quota 的 index、page-policy，interface/fitment/site-origin，infrastructure/quota/index 及 di/quota 共 5 文件；另补齐与首轮远端哈希一致的根 middleware.ts 和 eslint.config.mjs。最终 826 文件在 Git 仓库外隔离目录部署，远端 /files 的全部 SHA1 与本地 SHA256 清单逐一对应，确认不含 B4。候选 10 项后核对两正式别名未漂移才 promote；17 项发布检查通过，当前即时回退目标为首轮 B3。

### 已纠正的发布范围异常

`dpl_62z9d2V5dfbNXBeZa4weTvMVxmGH` 不再是有效验收版本。CLI 在 Git 子目录内将相对部署路径、--cwd 和进程 cwd 都扩大为父 Git 根，导致它实际上传了含 B4 的工作树；原本的本地 824 文件清单不能证明实际上传范围。切换后额外复核 GET /api/checkout 出现 B4 的 ready 响应，立即回退到首轮 B3，2026-10-28T06:00:04Z 回退完成，接口恢复 405。该版本短暂上线，不能声称“B4 从未发布”；B4 数据库迁移始终未应用。

随后 Git 外首个隔离候选 `dpl_Di7xffFdau974CPLV2sNXZpQqrjV` 又被运行时门禁拦截：原文件允许清单遗漏根 middleware.ts，未获 promote。补齐根入口后重新部署上述最终版本。部署前现在同时要求独立目录 dry-run 根路径及 826 文件检查、远端全部源码哈希检查、候选域名运行时拦截和正式结算接口 GET=405，不能只靠本地清单宣称没有 B4。

异常窗口的只读 Stripe webhook 查询返回事件总数 0、待处理/可重试事件 0；没有应用 B4 表/函数/迁移。本轮测试未创建订单或支付，但 0 webhook 不证明没有顾客尝试结算；该窗口有效结算请求可能因缺少 B4 RPC 而失败。异常日志保存在 invalid-origin-*、origin-b4-boundary-rollback.log 和 origin-incident-event-audit.json，原“通过”记录已标记无效，两个失败候选禁止再次 promote。最终正式内容恢复为 B3，B4 继续仅本地等待用户授权的测试/发布阶段。

Cloudflare 通过内置浏览器实际核实：免费套餐；根域名和 www 的 CNAME 均已代理，指向 bccf9f6428ed5075.vercel-dns-017.com。HTTP 对照中正常路径 Server=cloudflare，保留正式 Host/SNI 直接连接 Vercel 的 /cart 仍为 200/Server=Vercel，故域名白名单不能证明源站隔离。

SSL/TLS 概述只读确认：自动模式已启用，当前为 Full（界面“完全”），尚非 Full (strict)。未在本轮擅自修改全区域 TLS 模式；激活源站认证前应一并核对严格源证书校验及其他代理主机兼容性。临时 TLS 检查标签已关闭，用户规则编辑标签保留交接。

用户已亲自填写并启用 `NexAuto production origin verification`（规则 ID c3a3fb4781824130b4846bbf21ea4965），仅匹配两个正式域名，以 Set static 覆盖 `x-nexauto-origin-proof`。以只输出布尔值的方式核对规则活动状态和本机凭据一致性。高熵值保存在本地忽略目录 private/cloudflare-origin-proof.txt；报告和交付截图不重复输出值。Vercel 的 CLOUDFLARE_ORIGIN_SECRET 以 sensitive 类型仅作用于 production，CLOUDFLARE_ORIGIN_ENFORCE=1 同样仅作用于 production；通过 stdin 传送，不放入命令参数或日志，没有覆盖本地 .env 文件。

源站代码按 `CLOUDFLARE_ORIGIN_ENFORCE=1` 显式启用，缺失配置失败关闭；通过 Web Crypto 比较凭据，普通 CF-Ray/CF-Connecting-IP 不能替代验证。精确 OAuth、Stripe、Resend 和恢复回调继续由原认证处理器校验，不宽泛豁免路径前缀。补充代码已发布；静态资源及登记的机器回调不声称为网络层完全隔离。当前 Full/自动 TLS 的严格证书模式核对、告警接收人和运行 SLO 仍保留独立条件。

最终本地流水线为 529/529，源站配置、伪造头及回调原始正文负例通过；B4 的完整迁移重建/16 项数据库检查与构建后 8 项 HTTP 检查均通过。本地 Next 和专用 PostgreSQL 验收进程已停止。再次只读核实正式别名仍为 B3 部署，生产 checkout_attempts 表及 prepare_checkout_attempt 函数均不存在、迁移登记共 2 条，证明没有发布 B4。

最终源站发布后重新执行真实 A/B 的 14 项 JWT/账户 HTTP、跨账号拒绝及后台拒绝，全部通过并清理账号；6 项正式暖页/RSC/prefetch/豁免检查通过；94 个入口的 188 项匿名检查通过。source-specific 17 项包括正式根域名/www/checkout、B4 会话入口不存在（GET /api/checkout=405）、直连 /、/cart、/checkout、/api/account 缺凭据拒绝、伪造 CF 头拒绝、错凭据拒绝、有效凭据对照、未登录账户认证、五个机器回调负例。验收未发信、创建订单或支付会话。证据为 origin-production-verification.json、origin-candidate-http.json、origin-vercel-env.json、origin-remote-source-attestation.json、auth-http.json、warm-page-http.json 和 production-entrypoints-after.json。

## 证据与发布顺序

本地忽略目录 `outputs/b3-security-20261028/` 保存安全建议、函数/ACL/结构快照、部署入口盘点、隔离测试报告与全量 verify 日志。均不进入 public。数据库运行文件同处该目录，测试完成后停止本轮专用集群。

后续生产动作必须先核对当前部署/函数摘要与 ACL 漂移，审阅这一个增量迁移及恢复方案，在候选环境完成 Auth、入口、回调和恢复验收，再依原计划由所有者执行平台配置、凭据轮换及发布。权限收紧后的回退优先修复服务端调用；不得自动恢复 PUBLIC/anon/authenticated 的宽授权。未完成这些项目前，不能宣布 B3 或发布门禁关闭。
