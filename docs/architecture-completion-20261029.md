# 架构整改清单完成记录（2026-10-29，本地）

本轮完成上一轮严格复核列出的 700 条架构命中的整改。最终扫描覆盖 `src`、`app`、`lib`、`components`、`utils` 和根目录 `middleware.ts`，共 653 个生产源码文件，命中 0 条。原始清单保留在 `outputs/architecture-strict-20261028/architecture-backlog-before-completion.json`；当前清单、日志和源码摘要分别为同目录 `architecture-backlog.json`、`current-strict.log`、`source-manifest-final.json`。

这个结论对应本轮架构清单和本地验证，不代表 B4/B7 真实支付验收或正式发布已获放行。

## 已完成的清单

- [x] 领域与应用分层：业务类型、规则和仓储接口回到 domain；用例返回 Result；应用层不依赖数据库、支付 SDK、HTTP 或具体服务实现。结账、库存、适配、账户、后台、邮件和运行维护调用方均已迁移。
- [x] 注入与边界校验：数据库、会话、Stripe、邮件、地址服务集中装配；仓储使用注入连接；外部记录及响应经过 Zod 校验。后台读取、目录全量分页读取和旧仓储均已补齐真实 SDK 加合成传输的边界测试。
- [x] 模块公开接口：通过各模块 `index.ts` 通信，清理内部实现导入和客户端可达的服务端依赖。数据库创建位置检测同时覆盖旧目录和工厂别名。
- [x] 新组件替换：目录、选车、账户、车库、地址、购物车、雨刷购买、结账和付款确认使用新接口；调用方同步迁移，旧入口删除。购物车使用分组模型，前对与后片保持独立行，不增加旧组件 API 兼容层。
- [x] 剩余质量问题：清理断言与 any，将长函数按查询、校验、用例和展示职责拆分，拆分后台及商品内容区块。未关闭规则、缩小范围、增加违规基线，未通过压缩长函数规避检查。
- [x] 完整验收：类型、lint、全量测试、严格架构、两层覆盖率及隔离 production build 全绿；浏览器验证当前新组件的完整调用链。

主要实现入口：`src/domain/`、`src/application/`、`src/infrastructure/di/`、`src/interface/`，以及 `components/catalogue/`、`components/vehicle-finder/`、`components/account/`、`components/cart/`、`components/wiper-purchase/`、`components/checkout/`。仍放在 `lib/domain` 和 `lib/application` 的相应层同样纳入门禁和覆盖率。

已删除的旧组件包括 `cart-provider.tsx`、`wiper-set-purchase.tsx`、`storefront-catalog-browser.tsx`、`account-auth.tsx`、`checkout-success-actions.tsx`、旧账户区块、旧车型查找器及旧车辆上下文 provider。旧 `lib/queries/account.ts`、`admin.ts`、`catalog.ts`、`storefront-catalog.ts`、车辆及雨刷查询入口和旧 Supabase utils 也已随调用方迁移删除。

## 最终门禁

| 项目 | 当前结果 |
|---|---|
| 类型检查 / lint | 退出 0，无警告 |
| 完整测试 | 679/679，0 失败、0 跳过 |
| 严格架构 | 653 文件，0 命中 |
| domain 行 / 分支 / 函数覆盖率 | 95.66% / 92.25% / 96.82% |
| application 行 / 分支 / 函数覆盖率 | 99.15% / 95.61% / 99.54% |
| production build | 隔离目录构建通过；构建后比对并恢复 tsconfig |
| 浏览器 | 43/43，本机 Next → HTTP / SDK → 合成数据 → 页面 |
| diff 检查 / 依赖 | diff 检查通过；依赖与锁文件未新增或变更 |

完整顺序门禁由 `outputs/architecture-strict-20261028/run-final-gates.ps1` 执行，包含项目要求的七个阶段。构建使用明确指定的合成 Supabase 服务，Stripe、Resend 和地址服务密钥留空。原始 `verify.log` 是上一轮失败的历史记录；本轮总门禁记录为 `verify-final.log`、`final-gates.json` 和 `final-build-result.log`，不能混用。

覆盖率同时加载 `src` 与 `lib` 下全部相应模块，未被测试直接引用的模块仍进入分母；domain 和 application 的行、分支、函数门槛分别维持 90% 和 70%。检查器自身的回归测试也在完整测试中。

## 浏览器验收与修正

43 项记录见 `outputs/architecture-strict-20261028/browser-acceptance-current.json`。覆盖目录分页及返回、格式化 SKU 搜索、503 重试、迟到响应、筛选历史、适配状态、排序及长度分面；选车清除与重选；前后雨刷分行、数量上限、焦点恢复、刷新保留及删除；结账地址、优惠和支付服务故障；账户登录、地址新增编辑默认删除、车库保存恢复、姓名更新、跨账户隔离；普通顾客后台拒绝、管理员改价与前台核对；询价失败提示及退出会话。

验收发现并修正了共用收货地址边界的邮编校验：只接受四位数字，保留 `0110` 等前导零；浏览器与服务端使用同一校验。修正后重新构建并复验，非法邮编在付款请求前拒绝。针对性测试同时验证字母、长度错误和中间空格被拒绝。

本地预览代理曾使用与 Next 回环请求 URL 不一致的 Host / Origin，导致登录被来源校验拒绝；验收代理统一为 Next 使用的 `localhost:3113` 后复验通过，应用来源校验未修改。模拟服务重启前后的统计不合并伪造；当前 stats 仅对应最后一个实例。浏览器警告和错误日志为 0。

账户与购物车截图为同目录 `account-current.png`、`checkout-current.png`，后者记录支付服务不可用时的受控提示。没有声明移动端浏览器验收，因为当前工具未提供视口切换能力。

## 保留的业务约束与发布边界

- 不向客人展示供应商代发策略；系统继续按自有仓库履约设计。雨刷按散片长度库存，前对扣两片，同长两片也分别占用，后片独立；卡口仍可选后补，缺少卡口不编造已确认适配。
- 浏览器账户、地址、车库、价格和审计只写合成内存服务。付款、退款、实际发信和生产业务写入均未执行。模拟服务拒绝了非白名单写入；实际托管权限与 RLS 不能由合成验收替代。
- 模拟账户已退出，测试购物车清空，验收标签与 3113、3114、55442 临时服务均已关闭。
- B4/B7 迁移摘要与冻结值完全一致，未应用生产迁移，未 commit、push 或部署。真实 Stripe 测试模式、测试 webhook、历史 pending 订单核对、实物库存、及时到期任务和生产运行观察继续按原计划作为发布前置条件；B9 不提前放行。

B4 SHA256：`1e5e519116266f9a4e250ed38ea3a6a3160bf31daa73bba56c951368664cd533`。

B7 SHA256：`f283c4a9ea762a74bd7ae10f91dcd36fe7ac498f7b46b7b2a9f66cd14e34d921`。

本轮没有执行新的远端生产状态核验。既有 B3 部署与历史验收记录仍保留在执行日志中，不以本次本地结果更新生产状态。
