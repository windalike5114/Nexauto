# NexAutoParts B0 基线核查与阻塞记录

> 本文保留接续包的历史核查记录。2026-10-28 本地已核验补证、重跑全部门禁并关闭 B0/G0；最新实际结果见 [本地执行记录](optimization-local-execution-20261028.md)，不再以本文旧阻塞状态作为当前结论。

日期：2026 年 10 月 28 日，新西兰时间。执行依据为《完整优化方案与验收计划 V2》。

源码固定到 `b5d9a5560c68d3dc3ecd1f154356172930fd0272`。本轮完整克隆仓库、按锁文件安装已有依赖并实际运行全量测试、TypeScript、lint 和生产构建。未修改业务源码，未提交或推送，未部署，未执行数据库迁移或真实付款。

> 最新执行状态（2026-10-28，新西兰时间，第三轮）：**生产 build、lint、typecheck 均通过**。全量测试 490 项，489 通过，1 项因历史原始证据缺失而失败，0 跳过。39 个迁移文件的线上结构/函数/权限对照已形成，记录了迁移登记差异和一条目录来源缺失。A01 正式域名→部署→提交映射仍缺 Vercel 侧证据，历史验收仍缺原始文件，故 B0/G0 不能标记全部通过。第 2–10 节为此前检查历史；本轮结果见第 11 节。

## 1 当前批次结论

**B0 未完全通过，不能将当前项目或后续批次标记为验收完成。**源码基线和本地检查已形成可复现结果。Supabase 连接后已补做 A02 的数据库身份、对象权限、函数和迁移历史核查，详见第 8 节；A01 正式别名仍待核实。全量测试和工具门禁仍有阻塞。

V2 的 G0 要求提交、部署与数据库可对应；当前只有提交及 Vercel 状态回报，不足以认定当前正式域名对应该提交。原代码规范要求检查全绿，不允许把失败跳过后称交付完成。按此执行，本轮不合并或发布代码。

## 2 实际检查结果

| 检查 | 实际结果 | 结论 |
|---|---|---|
| Git 远程 main | b5d9a5560c68d3dc3ecd1f154356172930fd0272 | 源码基线通过 |
| 完整工作副本 | 克隆完成，业务源码无 diff，工作区干净 | 通过 |
| 仓库指令 | 当前树未发现 AGENTS.md | 无额外仓库指令 |
| 依赖安装 | npm ci --ignore-scripts --no-audit --no-fund；安装 395 个锁定依赖包，无新增项目依赖 | 安装完成；不代表全部生命周期脚本已执行 |
| TypeScript | npx --no-install tsc --noEmit，退出码 0 | 当前配置下通过，不代表 noUncheckedIndexedAccess 已开启 |
| 全量测试 | 489 项，477 通过，12 失败，0 跳过 | 未通过 |
| lint | CI=1 npm run lint 进入 Next ESLint 配置选择，退出码 1 | 未配置为可自动执行的质量门禁 |
| 生产 build | Next 编译成功；生成 sitemap.xml 时缺 Supabase 配置，退出码 1 | 完整构建未通过，不能只报编译成功 |
| Vercel 提交状态 | GitHub 回报 Deployment has completed，UTC 2026-10-27 21:42:55，即新西兰 10月28日10:42:55 | 仅确认该提交有成功部署记录 |
| 正式域名绑定 | 尚无已连接的 Vercel 读取权限 | A01 待核实 |
| 生产数据库 | 已连接 NexautoWeb，只读核查59张实体表、29个目标对象及16个相关函数，发现迁移登记与仓库不同 | A02 已取得环境证据，完整迁移对照及业务验收未完成 |

运行环境为 Node v24.22.1；锁文件实际解析为 Next 15.5.20、TypeScript 5.9.3、ESLint 9.39.4、tsx 4.23.1。构建未使用虚假密钥或关闭数据保护来绕过错误，也没有为构建注入生产服务密钥。

## 3 十二项失败逐项分类

以下分类是定位结果，不是为失败免责。源码字符串断言与当前实现不同，不能据此直接判定测试过时后删除，也不能把它等同于业务漏洞；需要保留对应安全/业务意图并改为当前实现的行为验收。

| 序号 | 失败位置 | 现象 | 后续处理 |
|---|---|---|---|
| F01 | tests/brake-returned-results-publish-20261025.test.mjs | 依赖 outputs 下未提交的 before-snapshot.json 和 application-candidates.json，文件缺失，测试文件加载失败 | 将可复现的脱敏/合成输入与一次性私有审计资料分开；用公开安全 fixture 保留规则和覆盖率验证，不复制私有输出 |
| F02 | catalog-publication-safety.test.mjs：catalog-only preview | 对固定预览文案的源码正则不匹配 | 沿实际组件检查不可售商品购买控制；后续用行为断言替代固定文案位置依赖 |
| F03 | catalog-publication-safety.test.mjs：canonical references | 要求查询已退役的 vehicle_fitment_applications | 改验当前 V5 身份和关联校验，继续拒绝旧/非法引用，不恢复旧表路径 |
| F04 | catalog-v3-foundation.test.mjs：generated preview-only | 要求 parts 页面直接包含 CompatiblePartsBrowser，当前页面已使用 StorefrontCatalogPage | 验证委托组件及真实可售规则；不能为了匹配测试恢复旧页面 |
| F05 | home-vehicle-finder-v3.test.mjs：latest library | 要求 NEXAUTO_V4 来源过滤及旧版本标记 | 以 V5 当前模型和有界导航验证来源/身份，不继续强制旧 V4 实现 |
| F06 | home-vehicle-finder-v3.test.mjs：published fitments | 要求 vehicle_product_fitments 旧表及 parts 直接调用 | 验当前 vehicle_catalog_product_fitments、已发布过滤、覆盖范围与位置 |
| F07 | home-vehicle-finder-v3.test.mjs：exact fields | 要求旧 chassisCodes 类型及旧选车组件源码结构 | 验候选集合、精确选择/友好组及服务端重建，不仅要求旧字段字符串 |
| F08 | home-vehicle-finder-v3.test.mjs：persist selection | 要求 parts 页面直接出现 readStoredVehicleContext 等旧实现 | 验 provider、服务端读取和新目录页面的跨页保存及取消换车行为 |
| F09 | home-vehicle-finder-v3.test.mjs：compact hero | 要求旧 grid 类和底盘标题字符串 | 将必要布局/无障碍验收放在当前组件，去除与旧类名绑定的业务通过判断 |
| F10 | home-vehicle-finder-v3.test.mjs：database filtering | 要求旧 generations 查询和全量 catalog 调用方式 | 验当前品牌/车型/年份有界查询、缓存前守卫和不返回全集 |
| F11 | oil-filter-catalog.test.ts：NOF1748 | 测试预期价格20，当前目录返回40；本轮数据库也确认为40 | 已有环境证据支持测试预期陈旧；后续保留价格验证意图更新测试，不修改实际售价 |
| F12 | vehicle-catalog-v5.test.mjs：runtime schema | 要求查询文件直接包含 vehicle_catalog_search，当前使用关系投影映射 | 验仍只访问 V5 对象且关联正确，不因断言恢复已替换视图查询 |

其中 F01 是验证资料不可复现，F11 是业务预期与数据冲突，其余十项涉及源码形态断言与当前实现不一致。每项仍保持失败，修订必须说明原验证意图如何由新测试覆盖，不跳过或排除整个文件。

## 4 本地构建阻塞定位

app/sitemap.ts 在构建期调用 listBulbCatalogSkus；lib/queries/bulb-catalog.ts 需要 Supabase 客户端配置。本地没有获授权的数据库环境配置，因此 sitemap 预渲染失败。

处理方式应由计划相关批次明确选择：在有权限的候选/CI 环境执行完整构建；或者到 B9 时按实际部署需求审查构建期/运行期数据边界。不能现在为了 B0 全绿删除灯泡 sitemap、吞掉所有错误或伪造数据库成功响应。

本轮没有运行 npm 生命周期安装脚本；编译所需依赖已足以进入 Next 编译和页面生成阶段。实际结果仍以 build 退出码为准。

## 5 数据出口和迁移清单

已定位 26 个 app/api 路由文件、1 个含 use server 的动作文件 app/admin/actions.ts、39 个 SQL 迁移文件。

| 出口组 | 路径范围 | 下一步核对 |
|---|---|---|
| 新车型导航 | /api/vehicles/catalog、makes、models、years、applications | 参数、范围、公共守卫、缓存前额度 |
| 旧雨刷接口 | /api/fitment/wipers/makes、models、years、variants、results | 兼容DTO、同一权限和额度，不恢复全集 |
| 商品分页 | /api/catalogue/page；shop/parts及商品页SSR/RSC | 24项、权威车型、公开字段和选择冲突 |
| 客户数据 | account、addresses、vehicles及认领路径 | 会话、资源归属及真实A/B账号矩阵 |
| 交易 | checkout、Stripe webhook、checkout success | 请求身份、计价、幂等、验签和订单状态 |
| 后台 | app/admin/actions.ts 与后台页面查询 | 管理角色、审计、库存与订单操作 |
| 内部恢复 | recovery/reconciliation、emails、webhooks | 机器授权、事件恢复与幂等 |
| 其他 | contact、coupons、address autocomplete、Resend webhook | 输入大小、授权、第三方签名及错误输出 |

这是源码入口清单，不是所有入口已安全的结论。后续只读复验已覆盖目标数据库对象，Storage 当前无 bucket；GraphQL 未安装扩展，但其他项目设置和默认域名仍需独立核实，不能扩大为全站无旁路。

## 6 下一批次的执行条件

按 B0→B1 顺序，下一步先完成可复现测试和质量入口的整改设计：保留失败意图、建立安全fixture、核对价格权威来源、配置非交互lint、建立架构检查与试点迁移清单。所有新代码继续执行原代码规范，不以兼容旧代码为由新增跨层依赖。

Supabase 已确认连接并完成第8节只读核查，不再列为未连接。Vercel 正式别名仍缺访问条件。Supabase 连接不会自动把服务密钥注入本地构建，也不会生成隔离测试库；不能为了构建读取或公开服务密钥，不要求用户在聊天粘贴密钥。

待环境可用后，先读取正式绑定和权限/迁移元数据，再按矩阵执行验证。需要测试账号/隔离数据库时单独准备，不能在生产做越权写入或真实付款实验。

在 B0 的未知项和检查失败有明确处置前，不将 G0 或 B1 标为通过；不会把现有12项失败从统一测试入口排除。业务修复、合并、发布及生产变更都还没有发生。

## 7 可复现命令

```bash
npm ci --ignore-scripts --no-audit --no-fund
npx --no-install tsc --noEmit
node --import tsx --test --test-reporter=tap --test-concurrency=2 tests/*.test.ts tests/*.test.mjs
CI=1 npm run lint
NEXT_TELEMETRY_DISABLED=1 npm run build
```

本轮完整日志位于本地 checks-b0 目录，未将大段源码失败输出或可能包含环境信息的原始日志发布到 GitHub。本报告保留脱敏结论和明确失败点；后续修复必须再次运行相关检查。

## 8 Supabase 连接后的只读复验

目标项目：NexautoWeb，引用 vvypnuleugwxtsfsozqg，ACTIVE_HEALTHY，PostgreSQL 17.6。数据库返回的检查起点为2026-10-27 23:22 UTC，即新西兰2026年10月28日12:22。只执行只读事务中的元数据查询，以及NOF1748单个商品商业状态查询；未读取客户、地址、订单内容，未调用写入RPC，未获取API或服务密钥。

### 8.1 权限边界

| 范围 | 实测元数据 | 结论及限制 |
|---|---|---|
| public实体表 | 59张，未开启RLS为0 | 通过此项元数据检查，不等于完整授权安全 |
| 车型/适配对象 | 19个目标表/视图，anon与authenticated表级及列级SELECT均false，service_role SELECT均true | 原始目录直读权限已收敛，不能再沿用旧公开读取结论 |
| 商品目录对象 | products、product_variants、product_attributes、wiper_sets、wiper_rear_addons、checkout_eligible_product_variants，共6个，匿名/登录SELECT均false | 数据库收权已有实际效果 |
| 私有事件表 | order_claim_events、stripe_webhook_events启用RLS；匿名/普通登录SELECT/INSERT/UPDATE/DELETE均false | 此项元数据通过 |
| 共享额度表 | fitment_quota_buckets、fitment_quota_vehicles同样RLS开启并撤销普通角色CRUD | 此项元数据通过；未本轮实际并发扣额度 |
| public视图 | 4个，均security_invoker=true，匿名/普通登录SELECT均false | 不把视图没有RLS标志误判为缺少表RLS |
| 内部函数 | 原四个内部写入函数及consume_fitment_quota，anon/authenticated EXECUTE均false，service_role true | 写入入口已收权；未实际调用 |
| 账户RLS | 地址与车辆的SELECT/INSERT/UPDATE/DELETE均带auth.uid()归属判断，UPDATE有USING及WITH CHECK | 规则存在；仍需真实A/B账号及服务端路径验收 |

29个目标对象的读权限检查全部满足预期。五个商品实体对象和结算视图仍可看到普通角色INSERT/UPDATE/DELETE的表级grant，但当前实体表只存在SELECT策略，视图为security_invoker。这不能直接等同于允许实际写入；本轮未做生产写入探测。后续B3评估清理多余grant及验证视图写路径，不能据此直接宣称已发生越权。

### 8.2 迁移与源码对应

Supabase迁移历史实际只登记1条：20261029/catalog_part_reference_fitments；仓库有39个SQL迁移文件。实际对象和收权已经存在，因此“未登记”不等于“未执行”，也不代表其余38项都应重放。

consume_fitment_quota的当前数据库函数体MD5为15857110da67c8b69b5efc60876c4a54；仓库20261107_shared_fitment_quotas.sql的函数体在按CRLF换行编码后得到完全相同摘要，说明这一函数体与固定源码一致，差异仅为换行形式。其他迁移仍需对象、约束、索引、函数及默认授权逐项映射；不能擅自填迁移登记或直接db push。

目前没有开发数据库分支。生产数据库可读不等于拥有可用的隔离测试环境，不创建可能产生费用的分支来替代验证条件。

### 8.3 交易与价格核查

- NOF1748数据库价格40，静态目录价格40，测试仍预期20。商品状态为active、public、approved、commerce active、checkout_enabled=true。确认的是当前价格，不扩大成其他SKU均已对齐。
- orders唯一索引覆盖id、order_number、stripe_session_id；未发现结算请求标识唯一约束。当前表中没有独立checkout request字段或结算尝试表。这进一步支持W02持久结算去重整改。
- 订单明细已有(order_id,source_line_key)唯一约束，应继续复用。
- orders、order_items、product_variants、wiper_sets未见非内部触发器；本轮没有看到数据库触发器替代应用层完成库存事务。仍需核查其他函数、外部同步及供应模式，不能仅凭此断言整个系统绝无扣库路径。

### 8.4 安全与性能Advisor

| 项目 | 当前结果 | 处置 |
|---|---|---|
| 三个函数search_path未固定 | claim_stripe_webhook_event、complete_stripe_webhook_event、claim_email_event；均仅service_role可执行 | 列B3加固，结合定义准备小迁移，当前不执行；不能把它们称公开匿名函数 |
| authenticated可执行SECURITY DEFINER | customer_profile_belongs_to_auth_user | 已核对其被地址/车辆RLS调用并传入auth.uid()；不能直接撤权破坏正常权限。仍需评估最小公开面及A/B行为 |
| 泄露密码保护 | 平台提示disabled | 核对实际Auth配置、套餐及业务影响后处理；当前未修改 |
| RLS开启但无policy | 28项INFO | 多数是服务端私有对象，默认拒绝符合用途；不自动添加USING(true) |
| 外键无覆盖索引 | 23项INFO | 结合实际查询、删除与锁等待评估，不一键加索引 |
| RLS身份函数重复求值 | 地址/车辆共8项WARN | 列性能任务，优化后必须重验归属语义 |
| 未使用索引 | 24项INFO | 不据短期统计删除索引，先核对统计周期和必要约束 |

官方说明：[函数search_path](https://supabase.com/docs/guides/database/database-linter?lint=0011_function_search_path_mutable)、[登录角色可执行高权限函数](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable)、[泄露密码保护](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection)、[RLS无策略](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy)、[外键索引](https://supabase.com/docs/guides/database/database-linter?lint=0001_unindexed_foreign_keys)、[RLS求值](https://supabase.com/docs/guides/database/database-linter?lint=0003_auth_rls_initplan)、[未使用索引](https://supabase.com/docs/guides/database/database-linter?lint=0005_unused_index)。

### 8.5 当前门禁状态

A02不再因Supabase未连接而阻塞：数据库基线和关键权限已取得E级元数据证据，迁移登记漂移已记录，完整对象对应仍需补齐。A13元数据子项通过，但匿名Data API实测、A/B账号、服务端越权和并发均没有因此变成通过。A01正式别名仍待Vercel核实。

12项本地失败、lint和构建状态维持原实际结果，没有为了这次数据库核查重跑或改写。F11已获得修订测试的依据；其他10项源码形态断言和1项缺失私有资料仍按原清单处置。B0整体未完全通过，未开展业务修复、合并或生产变更。


## 9 B0 验收阻塞修复第一轮（2026-10-28）

### 9.1 修改范围与依据

本轮只修改 6 个测试文件、package.json，并新增 eslint.config.mjs。业务实现、商品数据文件、数据库与依赖锁文件均未改动。未执行真实付款、迁移、提交、推送或部署。

| 文件 | 修订及保留的验收意图 |
|---|---|
| tests/oil-filter-catalog.test.ts | NOF1748 预期价格由 20 改为 40；依据当前源码商品记录及前轮数据库只读核实。未改动真实价格。其余商品字段断言保留。 |
| tests/catalog-publication-safety.test.mjs | 移除旧提示文案耦合，检查当前不可购买分支的联系入口及购买组件门控；canonical 引用改为 V5 表，同时禁止旧表，继续要求适配和雨刷配置均为 published。 |
| tests/catalog-v3-foundation.test.mjs | 保留历史导入器 preview-only 状态约束；页面检查沿当前 StorefrontCatalogPage 调用链，并要求当前商品读取的 approved/active/checkout_enabled 联合门控。 |
| tests/home-vehicle-finder-v3.test.mjs | 将 V4、旧页面直接查询及 Tailwind 布局断言更新为 V5 作用域、published 关系、数据库过滤、服务端重新解析选车、全局上下文接线及有界缓存读取检查。保留高置信雨刷演示不可购买检查。 |
| tests/vehicle-catalog-v5.test.mjs | 接受当前 application_years 加显式外键关系投影，继续禁止 V4/旧表；不强制恢复已经替换的 search 视图读取。 |
| tests/global-vehicle-context.test.ts | 增加 Cookie 一年有效期/Path/SameSite、浏览器读取与清除断言，以及车型摘要完整性、去重和缺省处理行为测试。 |
| package.json | lint 使用 eslint . --max-warnings=0；新增 typecheck 与全量 test 入口，采用原有 Node/tsx，不安装测试框架。 |
| eslint.config.mjs | 使用现有 Next 15 core-web-vitals、typescript 规则及锁文件已有 FlatCompat；忽略构建产物和临时输出，不忽略业务、脚本或测试源码，不关闭规则。 |

Next 15 官方配置依据：https://nextjs.org/docs/15/app/api-reference/config/eslint 。未新增、升级或重新锁定依赖。

### 9.2 实际验证结果

| 验证 | 本轮结果 | 门禁 |
|---|---|---|
| 针对性测试及相关行为套件 | 48 项全部通过，0 跳过 | 当前修改验证通过 |
| 全量测试 | 490 项，489 通过，1 失败，0 跳过；42.57 秒 | 未通过 |
| npm run typecheck | 退出码 0 | 仅当前 TypeScript 配置通过 |
| 本轮修改的测试及 ESLint 配置单独 lint | 退出码 0，无警告 | 当前修改验证通过 |
| 完整 npm run lint | 实际扫描 577 个文件；9 错误、110 警告，退出码 1 | 未通过，已从交互阻塞变为可自动诊断 |
| NEXT_TELEMETRY_DISABLED=1 npm run build | 退出码 1；当前首先阻塞于新启用的 lint 规则 | 未通过；原 sitemap 缺配置问题未被修复或验收 |
| git diff --check | 通过 | 差异格式通过 |

旧的 11 项可定位失败已经消除，新增一个车型摘要行为测试，所以总数由 489 增至 490。旧的六项选车检查均有对应的当前接线/作用域约束，未跳过测试。源码约束检查仍然不等于真实浏览器验收；选车→分类切换→加购流程的 E2E 仍待后续批次。

### 9.3 唯一剩余测试失败：历史发布证据未提供

`tests/brake-returned-results-publish-20261025.test.mjs` 原样保留，仍失败。直接缺少以下两个原始文件：

- outputs/brake-returned-results-import-20261025/before-snapshot.json
- outputs/brake-returned-results-inspection-20261025/application-candidates.json

其 buildPlan 还读取同一 import 输出目录下的 evidence：nibk-pn1472.html、nibk-pn1518.html、db1820-supplier.html、db2544-supplier.html、db2529-supplier.html、db1149-supplier.html、nibk-pn1219.html、bendix-hilux.pdf、db1482-supplier.html、nibk-pn1482.html。实际文件需由原执行备份恢复并验证来源，不可以空文件或手工模拟证据替代。测试验收目标仍为 22 个批准、20 个恢复、2 个插入、4 个已发布、158 个待核及 +61 application-year。

这些输出目录被仓库忽略，本次可访问的文件搜索未找到对应原始快照包。不能从当前生产库倒推 10 月 25 日的 before 状态；也没有为此读取或导出全量生产业务数据。当前不得声称历史 22 条发布结果已重新验证。

### 9.4 lint 债务与下一步执行顺序

完整 lint 的 9 个错误：

- 4 个 react/no-unescaped-entities：雨刷商品页、wiper-fitment-finder、wiper-set-purchase 的 JSX 文本字符。
- 2 个 no-explicit-any：admin-order.repository.ts 与 verify-pending-update-release.mts。
- 1 个 prefer-const：lib/queries/catalog.ts。
- 2 个 no-assign-module-variable：两个车型覆盖报告脚本使用 module 标识符。

110 个警告均为 no-unused-vars，跨现有业务、运维脚本和测试文件。保留原始完整 JSON 诊断，不使用关闭规则、忽略全目录或删除测试来消除它们。

后续依次执行：修复 9 个明确错误 → 按模块核对并清理 110 个未使用声明（保留初始化副作用）→ 再跑 lint/类型/相关测试 → 处理 sitemap 构建依赖和构建环境 → 完整回归。历史证据包及 Vercel 正式别名核对作为独立未完成项保留。B0 及 B1 架构验收均不能标记通过；本轮基础工具配置不等于分层、模块边界或覆盖率门禁已经落地。


## 10 B0 lint 清理第二轮（2026-10-28）

### 10.1 修复及范围

9 个 lint 错误均已修复：4 处 JSX 引号改为等价的 &quot;；目录查询未重新赋值的 let 改 const；两个报告脚本的 module 局部变量改名；发布验证结果数组改为明确的 ReleaseCheck 类型；管理员订单仓储通过两组固定 select 字段字面量推导查询类型，移除 any，并移除订单行的强制类型断言。既有查询过滤、排序、分页及旧订单号列兼容路径保留。

清理未引用的内部组件、内部函数、类型/图标导入和局部声明。删除未读取的地址自动补全状态及其 setter，保留现有建议结果、缓存、取消和错误处理逻辑。移除未使用的内部参数时同步修订调用点；公开组件保留原 props 类型。雨刷图片函数保留原参数类型与调用接口，用明确的函数类型声明其固定图片实现。

保留有实际执行作用的初始化：Serena 脚本 Promise.all 仍发出原有读取，只省略结果绑定；Focus 报告仍读取并解析原 PRODUCT_FILE；移除项目模块的未使用导入绑定时保留模块加载。未运行任何生产导入、发布或数据修复脚本。变更维护脚本仅执行 node --check 语法验证。

ESLint 的 no-unused-vars 改为 error，并设置 ignoreRestSiblings: true。原因是现有解构操作通过 `{ created_at, updated_at, ...semantic }` 等形式主动剔除字段，用于语义哈希、公开输出和缺字段负例。保留这些剔除操作及其输出，避免为 lint 改写数据语义。此项是明确的规则配置修订，并非声称所有原警告均通过删除代码消除；没有按变量名前缀、目录或整文件关闭检查。依据：https://eslint.org/docs/latest/rules/no-unused-vars#ignorerestsiblings 。

使用 ESLint 实际验证三种输入：普通未使用变量仍报 no-unused-vars；显式 any 仍报 no-explicit-any；用于剔除字段且使用了 rest 结果的解构允许通过。全仓命令仍保留 --max-warnings=0。

第一轮批量导入清理曾产生无关的导入格式变化，已在本轮差异复核中恢复，未保留这些格式改动。相对 b5d9a55 的累计差异为 48 个已跟踪文件加 1 个新增 ESLint 配置文件，含第一轮测试修订；没有新增依赖或修改依赖锁文件。

### 10.2 验证与剩余阻塞

| 检查 | 最新实际结果 |
|---|---|
| npm run lint | 退出码 0，0 错误，0 警告 |
| npm run typecheck | 退出码 0，按现有 tsconfig；尚未开启 noUncheckedIndexedAccess |
| npm test | 490 项，489 通过，1 失败，0 跳过；历史证据缺失测试仍保留 |
| 变更维护脚本语法 | 全部通过；只做语法检查，不执行脚本业务或生产写入 |
| 构建 | 编译成功，lint 和类型检查通过；sitemap.xml 预渲染失败，报 Supabase is not configured for the bulb catalogue |
| git diff --check | 通过 |
| Git/部署/数据库 | 改动尚未提交或推送；未部署、未改生产配置或数据库 |

本轮没有用强制断言、虚假密钥、忽略 TypeScript 错误或忽略构建 lint 来放行。历史发布测试缺失原始证据、构建环境依赖、正式域名部署映射和迁移完整对照仍为未完成事项。

### 10.3 架构整改所在批次

B1 才是业务代码结构整改的起点：落实 domain/application/infrastructure/interface 分层、模块公开接口、依赖注入装配、边界 schema、依赖约束与质量检查，并以车辆访问模块作为试点。B2–B8 对相应业务模块持续执行结构迁移，B9 汇总验收。当前 lint 清理不等于完成 B1，不宣称已完成全站分层、统一 DI、全量边界 schema、严格索引访问或覆盖率门禁。


## 11 B0 剩余项处理第三轮（2026-10-28）

### 11.1 已修复 sitemap 构建依赖

app/sitemap.ts 增加 `export const dynamic = "force-dynamic"`，明确该元数据路由需要在请求期读取服务器配置和最新商品可见性，而非在构建期连接生产数据库。保留商品查询和报错行为，没有提供虚假密钥，没有把数据库失败转换成空商品目录，也没有关闭任何类型或 lint 检查。

官方依据：https://nextjs.org/docs/15/app/api-reference/file-conventions/metadata/sitemap 。该特殊 Route Handler 默认缓存，可通过动态配置选择运行方式。

实际构建退出码 0；输出显示 `ƒ /sitemap.xml`，生成了 `.next/server/app/sitemap.xml/route.js`，且 sitemap 不在 prerender-manifest 的静态 routes 中。构建、类型、lint 均完成。该结果证明构建不需要生产数据库凭据；没有据此声称已验证部署环境的运行时 sitemap XML。发布环境仍须具备既有服务器配置。

### 11.2 历史验收资料追查及缺件诊断

GitHub Actions runs 查询返回 total_count=0；Releases 查询返回空数组。仓库中的 outputs 被忽略，当前可访问文件中未找到原始证据包。此前文件搜索亦未找到对应快照。不能从当前数据库还原 10 月 25 日的 before 状态。

新增 tests/fixtures/brake-returned-results-20261025/required-files.json 和 README.md，列明完整恢复路径与运行方式。历史测试现在先报告全部缺件，然后执行原有验收；22/20/2/4/158 和 +61 的断言均保留，npm test 继续运行该测试，没有 skip 或改变预期来放行。

需要恢复的是两个原始 JSON 和十个证据文件，可只提供这 12 个文件的压缩包，无需导出客户或订单资料：

- outputs/brake-returned-results-import-20261025/before-snapshot.json
- outputs/brake-returned-results-inspection-20261025/application-candidates.json
- outputs/brake-returned-results-import-20261025/evidence/nibk-pn1472.html
- outputs/brake-returned-results-import-20261025/evidence/nibk-pn1518.html
- outputs/brake-returned-results-import-20261025/evidence/db1820-supplier.html
- outputs/brake-returned-results-import-20261025/evidence/db2544-supplier.html
- outputs/brake-returned-results-import-20261025/evidence/db2529-supplier.html
- outputs/brake-returned-results-import-20261025/evidence/db1149-supplier.html
- outputs/brake-returned-results-import-20261025/evidence/nibk-pn1219.html
- outputs/brake-returned-results-import-20261025/evidence/bendix-hilux.pdf
- outputs/brake-returned-results-import-20261025/evidence/db1482-supplier.html
- outputs/brake-returned-results-import-20261025/evidence/nibk-pn1482.html

### 11.3 A02 数据库基线对照结果

本轮全部数据库查询均使用只读事务及 10–15 秒语句超时，只读取系统目录、对象权限、函数定义和指定的目录配置登记，没有读取客户、地址、订单或付款记录，没有执行 DDL/DML、repair 或 apply_migration。

- 对照当前 63 个公开 schema 关系对象（59 张实体表、4 个视图）、19 个函数和 14 个非内部触发器；并采集列、约束、索引、策略、视图安全选项。
- 39 个迁移文件逐一记录 SHA-256，比较显式创建对象及显式 add column 的存在性；活动对象没有发现无法解释的缺失。早期迁移中的旧车型表、桥接列和依赖索引，由 20261026_retire_legacy_vehicle_catalog 的 DROP TABLE / DROP COLUMN 解释，不能按“缺失”直接补建。
- 21 个源码函数名中，2 个旧 save_customer_vehicle / save_customer_vehicle_v2 已明确退役；其余 19 个现用函数均匹配：17 个仅 CRLF/LF 不同，1 个字节一致，save_customer_vehicle_v5 仅字符串/注释之外的空白不同。函数体匹配不等于权限或运行行为自动通过。
- 29 个保护对象，anon/authenticated 均无表级或列级 SELECT，service_role 均有 SELECT。6 个商品对象仍有 anon/authenticated 的部分写权限授权，RLS/视图限制仍在，未用生产写入探测；按前轮结论列入 B3 最小授权整改。
- 实际迁移登记仍只有 20261029/catalog_part_reference_fitments，不能代表其余 38 个脚本未生效。禁止直接重放或把全部文件标为 applied。待受控迁移整理时，以本轮快照为基线逐项确认。
- 确认 Akebono、Toyota OE、Ryco、灯泡等产品线/编号体系登记存在。指定来源检查发现 **BENDIX_SWIFT_DB1117_CROSSCHECK_2026 没有对应行**，虽然 20261102 源迁移包含该登记；JNBK_D22_DB438_CROSSREF_2026 已存在。这是已确认的配置数据差异，留待后续来源修复，不宣称该种子迁移完整执行，也不因 B0 核查而改生产目录。

A02 的“识别并记录真实 schema/迁移/ACL/函数/配置差异”已完成本轮基线取证；不等于所有数据库安全和业务验收已经完成。以下为结构存在性摘要，不是完整 DML 重放证明或全量 SQL 语义等价证明。迁移文件日期名仅作源码标识，不证明线上执行日期。

| 源迁移文件 | 显式创建对象（存在/声明） | 显式新增列（存在/声明） | 说明 |
|---|---|---|---|
| 20260715_stripe_webhook_idempotency.sql | 8/8 | 4/4 | 对象存在性相符 |
| 20260716_checkout_contract_stabilisation.sql | 2/3 | 9/10 | 旧车型对象/列及依赖索引已随退役迁移移除 |
| 20260716_lock_down_webhook_rpc_and_email_claim.sql | 1/1 | 0/0 | 对象存在性相符 |
| 20260716_operational_recovery.sql | 4/4 | 3/3 | 对象存在性相符 |
| 20260719_customer_addresses.sql | 9/9 | 0/0 | 对象存在性相符 |
| 20260719_customer_addresses_rls_helper.sql | 1/1 | 0/0 | 对象存在性相符 |
| 20260723_customer_vehicles_rls_hardening.sql | 0/0 | 0/0 | 权限/约束/配置或数据脚本；无新增对象不代表未执行 |
| 20260723_customer_vehicles_stabilisation.sql | 5/7 | 3/3 | 旧车型对象/列及依赖索引已随退役迁移移除 |
| 20260724_guest_order_claiming.sql | 7/7 | 1/1 | 对象存在性相符 |
| 20260724_h11_lighting_bundle.sql | 0/0 | 0/0 | 权限/约束/配置或数据脚本；无新增对象不代表未执行 |
| 20260726_backfill_order_numbers.sql | 0/0 | 1/1 | 对象存在性相符 |
| 20260726_order_number_allocation_collision_skip.sql | 1/1 | 0/0 | 对象存在性相符 |
| 20260726_order_number_snapshot_json_compat.sql | 1/1 | 0/0 | 对象存在性相符 |
| 20260811_catalog_add_rear_wiper_battery_oil_filter.sql | 0/0 | 0/0 | 权限/约束/配置或数据脚本；无新增对象不代表未执行 |
| 20261006_vehicle_catalog_v2.sql | 11/37 | 1/5 | 旧车型对象/列及依赖索引已随退役迁移移除 |
| 20261007_nexauto_v2_fitment_bridge.sql | 0/3 | 0/0 | 旧车型对象/列及依赖索引已随退役迁移移除 |
| 20261007_wiper_master_authority.sql | 0/0 | 0/0 | 权限/约束/配置或数据脚本；无新增对象不代表未执行 |
| 20261020_catalog_publication_safety.sql | 7/7 | 20/20 | 对象存在性相符 |
| 20261021_catalog_v3_product_foundation.sql | 5/8 | 0/1 | 旧车型对象/列及依赖索引已随退役迁移移除 |
| 20261022_filter_product_page_specs.sql | 0/0 | 9/9 | 对象存在性相符 |
| 20261023_brake_pad_product_page_specs.sql | 1/1 | 0/0 | 对象存在性相符 |
| 20261024_vehicle_catalog_v5.sql | 27/27 | 0/0 | 对象存在性相符 |
| 20261025_vehicle_catalog_v5_commerce_bridge.sql | 5/5 | 4/4 | 对象存在性相符 |
| 20261025_wipertech_authoritative_lengths.sql | 3/3 | 0/0 | 对象存在性相符 |
| 20261026_retire_legacy_vehicle_catalog.sql | 1/1 | 0/0 | 对象存在性相符 |
| 20261026_wiper_commerce_extended_front_lengths.sql | 0/0 | 0/0 | 权限/约束/配置或数据脚本；无新增对象不代表未执行 |
| 20261027_oil_filter_identifier_normalization.sql | 1/1 | 4/4 | 对象存在性相符 |
| 20261028_brake_pad_identifier_normalization.sql | 0/0 | 0/0 | 权限/约束/配置或数据脚本；无新增对象不代表未执行 |
| 20261029_catalog_part_reference_fitments.sql | 10/10 | 0/0 | 对象存在性相符 |
| 20261030_akebono_brake_pad_reference_scheme.sql | 0/0 | 0/0 | 权限/约束/配置或数据脚本；无新增对象不代表未执行 |
| 20261031_swift_azg_db1941_crossref_source.sql | 0/0 | 0/0 | 权限/约束/配置或数据脚本；无新增对象不代表未执行 |
| 20261101_toyota_oe_brake_reference_scheme.sql | 0/0 | 0/0 | 权限/约束/配置或数据脚本；无新增对象不代表未执行 |
| 20261102_search_validated_brake_reference_sources.sql | 0/0 | 0/0 | 来源登记存在差异，详见上文 |
| 20261103_ryco_oil_air_filter_reference_lines.sql | 0/0 | 0/0 | 权限/约束/配置或数据脚本；无新增对象不代表未执行 |
| 20261104_bulb_product_line_database.sql | 0/0 | 0/0 | 权限/约束/配置或数据脚本；无新增对象不代表未执行 |
| 20261105_private_events_and_internal_functions.sql | 0/0 | 0/0 | 权限/约束/配置或数据脚本；无新增对象不代表未执行 |
| 20261106_vehicle_catalog_server_access.sql | 0/0 | 0/0 | 权限/约束/配置或数据脚本；无新增对象不代表未执行 |
| 20261107_shared_fitment_quotas.sql | 5/5 | 0/0 | 对象存在性相符 |
| 20261108_storefront_catalogue_server_access.sql | 0/0 | 0/0 | 权限/约束/配置或数据脚本；无新增对象不代表未执行 |

#### 源迁移指纹

固定源码仍为 b5d9a5560c68d3dc3ecd1f154356172930fd0272，以下指纹用于对应本轮比较的原始 SQL 文件。

| 文件 | SHA-256 |
|---|---|
| 20260715_stripe_webhook_idempotency.sql | 0b2576cfabf11af3ed2ed801ef1a73152f6e0981fd4b0fe61a3943b3c8f7adaf |
| 20260716_checkout_contract_stabilisation.sql | 4ae6cd05f2cc33d55cc4bccc5a00d878c7f702d04172475db0eacc17ad8fc13c |
| 20260716_lock_down_webhook_rpc_and_email_claim.sql | 2bc8ac5aa3cf247f59a5f4bc5e9c8889b33a197ffa4e5f7c388b44ee5db563ac |
| 20260716_operational_recovery.sql | f1c3497dc1878d69adcea1c764c82f15275b433460b4ea176433556017838c89 |
| 20260719_customer_addresses.sql | d1243e0f5a610d960f3b8f7f26ee610c07ac2a49edfa3e5bd875309044f9e20d |
| 20260719_customer_addresses_rls_helper.sql | c425b23659421e93d2416d0fce4b9ec16689b203cca7b67c7de53c5c79714cb1 |
| 20260723_customer_vehicles_rls_hardening.sql | 0789964a210ddd0b016ead85149be2e62a6248488d4755aaf2988029396b0c96 |
| 20260723_customer_vehicles_stabilisation.sql | 1580d499068f3c0ac44b12dd5719db176908a276f2d6594bf39174d5598da164 |
| 20260724_guest_order_claiming.sql | 3bcd904272ca2b01160da1263f3c104cd5c84469e5503651f451e9f7689b69fb |
| 20260724_h11_lighting_bundle.sql | baa8225109b0c1f53bafa3f515d631e371cfed82cf6cba7c2fbea7c0fbb88f78 |
| 20260726_backfill_order_numbers.sql | cde60f4144f99bb2cfabac2f58ff07d8bfaa7c9003b2a267e94cbffab3a6b291 |
| 20260726_order_number_allocation_collision_skip.sql | c5df1db7b2b8bb53fdf8f627329f62fc1e43ae5e3be81f614d7b6394c7c86f67 |
| 20260726_order_number_snapshot_json_compat.sql | 872c4d2f1593444dc28ace51f781ffa958594bfb325a93abed1ea1e28e294ff3 |
| 20260811_catalog_add_rear_wiper_battery_oil_filter.sql | 6cd032506c1faee740564a1b67ad74b4ca3c43a4c627aed53f137b2289ff0817 |
| 20261006_vehicle_catalog_v2.sql | 992e1c0e89ff3bda76441e40da57992935eb94a757e01ae1828685c13003b67d |
| 20261007_nexauto_v2_fitment_bridge.sql | c95b69ae4d4fec7bef5cf88074a5ad401813b27f5cf633a8e29095e7c3c6ac6b |
| 20261007_wiper_master_authority.sql | 6d865d429850ded201c002ba3d824ab35b35a1626223fe8c6bd4bd4379cbf32a |
| 20261020_catalog_publication_safety.sql | ba3e236f2f4b527dbc1a6be76b421c1933280983d676621abbaf2453e908f810 |
| 20261021_catalog_v3_product_foundation.sql | 40cf793a3e960f8924403dbe27a7d6293c4dac4f169ea8421e49cfd2bc517048 |
| 20261022_filter_product_page_specs.sql | c5c549fcbdfa819c95d62d272e65f054464350973b2c02ca6ff47e4d4baf4403 |
| 20261023_brake_pad_product_page_specs.sql | db5c35d48f61194bc834ef219e68a8532d62b27ce8d1607ef9c83e9258bcce4d |
| 20261024_vehicle_catalog_v5.sql | ee1b1b409b3daad112636d5b10be6be435c6a5dd57d335f02e3694ca0b7e207c |
| 20261025_vehicle_catalog_v5_commerce_bridge.sql | 0c075d8137c764964ebe363ce812b4fe191d234427aa1b01075d09aa9e9faade |
| 20261025_wipertech_authoritative_lengths.sql | 9be6e8a8a27209091069bde79589a1b77a5f99c330503d0f8e453b8376b2e8ae |
| 20261026_retire_legacy_vehicle_catalog.sql | d32f783f489c17359f57931e655cd060bd50b97633731c935e7af1d1de385ad7 |
| 20261026_wiper_commerce_extended_front_lengths.sql | e2057d4983493df9c16e37372edc09ace9a6a881d5939c84a35c50bba14bfe72 |
| 20261027_oil_filter_identifier_normalization.sql | 0e0f5ec77af70cee456f63bb48bf90acde3e219cc31d39d9a86bc63e4462fc3f |
| 20261028_brake_pad_identifier_normalization.sql | 149530e2f087ec7831b8c4373cab93c129f26079f2648e516645d29a658be87e |
| 20261029_catalog_part_reference_fitments.sql | d8dcf025b9cff0f23ce57c7db5379c8b7a89d1e2469a48ad5468ea29f70c6497 |
| 20261030_akebono_brake_pad_reference_scheme.sql | 11f97802612b73e52370a410373e3480e5090b8f66391bbc8f28b68ae07222bb |
| 20261031_swift_azg_db1941_crossref_source.sql | 0138797d3f08b817b8821a92398278ea2f7c2b87fc6473d2dbaff666ec530416 |
| 20261101_toyota_oe_brake_reference_scheme.sql | cb377ffe8132c77525ac1eb920f7a0bda453d02e794deeb4e7aa604ab2b4e8ef |
| 20261102_search_validated_brake_reference_sources.sql | 849b5970b88212819dc706e5595dfa82f19bd769cdb92c3e7d5e5892475051be |
| 20261103_ryco_oil_air_filter_reference_lines.sql | 14119e9041d13eaf4c3fb4b186d75aa15014b6ccfd7959547e16c94eb7ca4e32 |
| 20261104_bulb_product_line_database.sql | e117f090c107e5ae0593c186e7cd3dd96c103e3992b6c44ff1c541a3fa6b1ab1 |
| 20261105_private_events_and_internal_functions.sql | 9e7f045367f87782907045a773cf833e38238cd916be009839acaf7c36af1653 |
| 20261106_vehicle_catalog_server_access.sql | 5508c34f39982731a2bf43870d442d906436474f01fbd9793ce60d01370677f6 |
| 20261107_shared_fitment_quotas.sql | b7c7f2e7a2d1ec11aed900952582a08a2dbbed4bf5d1fc5b83655881b1e432aa |
| 20261108_storefront_catalogue_server_access.sql | 83ef7abffaccfdbd685e63b6a69c6395a95c62cf18a740c9aef303c9b707ec0e |

### 11.4 A01 正式部署映射仍需平台证据

GitHub 对 b5d9a55 的当前 Vercel 提交状态仍为 success，对应平台页面：
https://vercel.com/windalike5104-3042s-projects/nexauto/F8Wg1eYFhhfXELsVzTD4KhosPYAu

网页读取可看到正式站点内容，但不含足以确认提交对应关系的部署标识。当前没有可用的 Vercel 读取接口；本地直接请求正式站点返回 403，未取得可信部署指纹。没有尝试登录、获取凭据或绕过访问限制。GitHub 的 deployments 集合不在当前 fetch 工具允许的接口范围内，故也未从该接口补齐映射。

需要 Vercel 的只读导出或连接后读取以下字段：项目 ID、不可变 deployment ID/URL、构建来源 commit SHA 或手工发布 source 文件哈希、当前正式域名 alias 指向的 deployment ID、目标环境和 ready 状态。不能用“GitHub 部署成功”代替 alias 验证。

### 11.5 最新门禁与收尾要求

| 项目 | 最新结果 |
|---|---|
| npm run build（NEXT_TELEMETRY_DISABLED=1） | 通过，退出码 0 |
| npm run lint | 通过，退出码 0，0 错误、0 警告 |
| npm run typecheck | 通过，退出码 0 |
| npm test | 490 项，489 通过，1 失败，0 跳过；38.11 秒 |
| 历史发布验收 | 失败；已给出 12 个缺件的完整清单，未虚构或跳过 |
| A02 真实数据库基线与差异登记 | 已完成本轮只读取证与对照；差异保留到后续修复 |
| A01 正式域名→部署→提交 | 未完成；缺 Vercel 侧映射证据 |
| git diff --check | 通过 |
| 提交/推送/部署/生产数据变更 | 本轮均未执行 |

仍需外部提供的两项资料：原始历史证据包；Vercel 只读部署和正式域名映射（可提供导出，或连接后读取）。资料到位后，重跑历史验收并完成 A01，才能如实关闭 B0/G0。不需要重做已经通过的构建和本轮数据库取证；如源码或生产环境期间变化，则针对变化补验。
