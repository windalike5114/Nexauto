# B3 每日生产巡检与告警（2026-10-28）

用户授权收件人：[个人告警邮箱已隐去]、admin@nexautoparts.co.nz。只用于运行告警，不改变订单通知或顾客页面。当前供应、库存和仓库设计维持既定策略。

## 已发布内容

当前生产部署 `dpl_HyCwRMMYqxVNYZ2jYfi35Ykt3rZo`，基于先前已逐文件核验的 B3 部署 `dpl_4nKjm5R1SLhcpuZVJt6raUG8gTfz`，仅叠加告警模块、邮件可选幂等参数、精确 GET 回调豁免及每日计划。部署源位于父 Git 仓库之外；上传前检查 834 文件，远端逐一校验 SHA1/本机 SHA256，无新增非清单文件，根 middleware.ts 保留，B4 模块及结账路由均未带入。

Vercel Hobby 的原生计划只能每天一次，可能在所选小时内延后执行。本任务是 `0 21 * * *` UTC：当前新西兰夏令时约每天 10:00–10:59，冬令时约 09:00–09:59。没有升级套餐。平台记录任务已启用，绑定当前生产部署；本轮仅完成受控手动调用，首次自动触发尚未观察。

入口为 `GET /api/internal/ops/monitor`。仅此路径与方法豁免源站凭据，处理器先校验服务器私密 Bearer，再解析参数或执行任何查询/发送。缺失和错误凭据为 401；未配置凭据为 503。接受 OPS_MONITOR_SECRET 或 CRON_SECRET，比较固定长度摘要；原有 INTERNAL_RECOVERY_SECRET 不变。新增的 CRON_SECRET 经确认此前不存在，未覆盖已有令牌。收件人 JSON 保存在 production-only OPS_ALERT_RECIPIENTS，私密令牌通过 stdin 配置，无 NEXT_PUBLIC 暴露。

## 检测及发送规则

- 固定访问正式域名 `/cart` 和 `/api/vehicles/catalog`，期待 200；失败、超时、429 都列为异常。目录探测照常消耗一条真实配额，不绕过限制，不创建订单或付款。
- 服务端 RPC 只返回最多 1001 的汇总计数：过期超过一小时的配额；超过 15 分钟仍待处理/重试的支付回调和邮件；当前数据库锁等待。邮件汇总排除 operational_alert，避免告警自身触发循环。配额超过 1000 或其他积压/锁等待非零时告警。
- 数据库探测失败时发送固定的存储不可用通知；通过邮件提供方的每日固定幂等键保护重试，此场景无法依赖数据库留存运行记录。
- 正常结果只写运行记录，不发邮件。异常和显式 `?test=1` 使用不同的每日键，数据库原子领取五分钟租约，冻结原始报告，令牌保护完成确认。重试使用同一冻结邮件和 Resend 幂等键；发送失败不确认，旧任务令牌不能完成新任务。一个日键最多发送一次，因此当天重复探测不会发出新的同类告警。
- 新增 ops_monitor_runs 启用 RLS，撤销 PUBLIC/anon/authenticated 表权限和三个 RPC 的执行权限；服务端使用 SECURITY INVOKER、空 search_path 和五秒 SQL 超时。每次领取清理 30 天前记录。数据仅含日期、故障类别、计数和邮件提供方标识，不保存 Cookie、密钥或顾客/订单内容。

增量迁移 `supabase/migrations/20261028062032_b3_operational_alerts.sql` 已单独应用；平台迁移登记总数为 3。未执行全量 db push，未应用 B4 迁移；生产 checkout_attempts 表仍不存在。

## 验收证据

证据位于本机忽略目录 `outputs/ops-alerts-20261028/`，不得复制 private 子目录或凭据到公开位置。

| 检查 | 结果 |
|---|---|
| 全量 npm run verify | 退出 0；536 测试通过，0 失败；355 源文件，架构违规 0；类型、lint、构建通过 |
| domain 覆盖率 | 行 98.74%、分支 96.12%、函数 99.37% |
| application 覆盖率 | 行 100%、分支 96.79%、函数 100% |
| 隔离 PostgreSQL | 20/20；独立空结构数据库 nexauto_ops_isolated，合成数据；4 个进程并发仅领取一次；权限、租约、旧令牌和确认检查通过 |
| 远端源码 | 834 文件逐个匹配；B4 不包含 |
| 候选 HTTP | 12/12；匿名/错误告警凭据拒绝，有效令牌无效参数 400，机器回调认证保留 |
| 发布后 HTTP | 20/20；两正式域名、源站阻断/有效凭据对照、回调、告警鉴权通过；GET /api/checkout 仍为 405 |
| 连通性邮件 | 2026-10-28T06:33:08Z 发送给两个指定邮箱；Resend 回调更新 email_events 为 delivered，无错误；这不代表人工确认收件箱或阅读 |
| 重复测试 | 第二次调用返回 already-recorded，只有一条测试邮件记录 |
| 生产首次手动巡检 | healthy；配额积压、邮件积压、回调积压、等待锁均为 0；健康日记录没有发送邮件 |
| 定时任务配置 | enabled，绑定上述生产部署，路径和 UTC 计划核对一致；首次自动执行尚待观察 |

关键记录：source-manifest.json、candidate-verification.json、production-verification.json、mail-invocation.json、production-mail-audit.json、cron-state.json、isolated-postgres.json、verify.log。

## 剩余条件与恢复

这是一条免费每日基线，无法在故障发生后几分钟内发现，也不能监测自身平台、任务执行或邮件提供方的完全中断；同一平台运行的自检不能替代独立外部可用性监测。目录 429 会提示异常但未区分真实容量、共用网络或机器人流量。尚无长期 NAT 误伤率、P95 延迟、TTL 积压趋势或 SLO 证据，故不据此整体关闭 B3。自动运行验证需要查看后续实际记录，不用手动调用冒充。

若需回退，先切回已验证的上一安全部署并核实平台定时任务状态。私有增量表及配置可暂保留，不能恢复目录公开写权限。B4 继续只保留本地，未来发布仍须 Stripe 测试模式完整付款验收。

## 2026-10-29 生产只读复核

两个正式别名仍指向 `dpl_HyCwRMMYqxVNYZ2jYfi35Ykt3rZo`，定时任务启用、部署和计划一致。Vercel 请求记录在计划窗口内检出 `/api/internal/ops/monitor` GET/200：UTC 2026-10-28 21:35:11，即新西兰时间 10 月 29 日 10:35:11。现有日志未包含触发来源/User-Agent，因此保留自动调度来源证据的限制。

UTC 2026-10-29 07:26:43（新西兰时间 20:26）在 READ ONLY 事务中调用聚合快照，staleQuota/stuckEmails/stuckWebhooks/waitingLocks 均为 0。既有两条巡检记录仍来自前次手动调用；本轮未调用会写记录或发送告警的生产巡检入口。B4/B7 表仍不存在，历史订单聚合仍为 14 paid、42 pending，未选取客户明细或修改订单。证据见 `outputs/b4b7-stripe-test-20261029/b3-vercel-read-only.json`、`b3-database-read-only.json`。长期误伤、延迟、TTL 趋势和独立监测仍待补齐，B3 不整体关闭。
