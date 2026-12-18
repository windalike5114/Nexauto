# B1 车辆访问试点与架构门禁

固定基线 b5d9a5560c68d3dc3ecd1f154356172930fd0272。实施前已关闭 B0/G0，依据为 optimization-local-execution-20261028.md。按 V2 方案逐模块迁移，现有根目录 App Router 保留，避免同时创建第二个 src/app 路由树。

## 结构与行为

| 层 | 本批职责 |
|---|---|
| src/domain/vehicle、quota、result | 车型实体/仓储端口、显示归并规则、500 配置上限、额度存储端口、Result |
| src/application/vehicle、quota | 注入仓储的目录/配置查询、共享额度消费，返回固定错误 Result；无 HTTP、数据库、环境变量 |
| src/infrastructure/vehicle、vehicle-data | 原有有界 SQL、active/make/model/year 作用域、关系投影、数据库 zod 校验和映射、原缓存键/时效 |
| src/infrastructure/quota、observability | 原 HMAC、Cookie、可信网络、来源核验、3 秒 RPC 超时、配置读取和聚合计时；RPC 响应用 zod 校验 |
| src/interface/vehicle、fitment | zod 请求/响应边界、重复参数拒绝、DTO 字段裁剪、HTTP 错误/限流头、安全日志 |
| src/infrastructure/di | 服务角色客户端、仓储、用例、额度存储及 HTTP 适配唯一组合点；quota 为 Edge 兼容装配，vehicle 标记 server-only |
| app/api/vehicles/catalog、applications | 仅导出已装配处理器 |

没有新增车型库、商品/价格/库存来源或依赖。沿用已有 zod、tsx、Node test runner、TypeScript 和锁文件。保留缓存前额度消费、同源保护、429/503 区分、Retry-After、签名会话和错误脱敏。真实映射器超过 500 配置现返回明确领域错误，经用例映射为 422；非法数据库行或输出返回固定 500。

strict 保持开启，全站新增 noUncheckedIndexedAccess。旧代码的索引访问按实际空集合处理：图片无内容时不访问缺失图片，轮播回落到已有首张，观察器检查空记录；价格/计价结果缺行明确失败，不使用零价掩盖。没有新增 any、强制断言、忽略类型错误或关闭 lint。按 React 技能检查本批组件，没有把早返回放到尚未执行的 Hook 之前。

## 自动门禁

`npm run architecture` 使用 TypeScript AST 和项目实际路径别名解析器检查 src 各层、公开 index、静态/动态导入、非字面量导入、未解析路径、循环、客户端传递依赖、组件基础设施导入、应用层运行时对象、any/断言和 50 行函数限制。带 Repository/Service/Client/Adapter/Store 后缀的具体服务实例限制在 DI。扫描根目录 app/lib/components 与 src 的内部依赖图；新分层约束作用于 src，既有 lib 的业务模块按后续批次迁移，不宣称旧站全部分层完成。

`tests/architecture-gate.test.mjs` 实际创建反例文件，验证跨层/私有模块/动态及别名导入、循环、间接客户端服务访问、具体服务装配、类型与函数长度违规被拒绝；并有合法端口/DI 正例。不是用源码字符串模拟检查器结论。

`npm run test:coverage:domain` 的行/分支/函数门槛均为 90%；application 均为 70%。load-coverage-modules.mjs 预载迁移后的所有纯模块，未被测试导入的新模块也进入分母；类型声明可能受 tsx/V8 映射影响显示为非 100%，以真实报告为准。行为测试通过注入仓储覆盖目录分支、原始查询传递、失败、500/501 配置、额度故障、边界校验、输出裁剪和缓存前拒绝。数据库行映射、旧接口安全与历史发布负例继续保留。

`npm run verify` 顺序运行 typecheck → lint → 全量 test → architecture → 两层覆盖率 → build。typecheck 与 build 不并行，避免生成类型文件竞争。没有加入新依赖。

## 兼容桥接与退出条件

| 桥接路径 | 现有调用方 | 删除条件及后续批次 |
|---|---|---|
| lib/application/fitment/public-api.ts | middleware、旧 vehicles makes/models/years、wipers API、legacy-vehicle-api、storefront catalogue-api、额度/接口测试 | B3 入口逐项迁到 src/interface；迁后所有调用方直接使用对应公开接口/DI，rg 无调用后删除 |
| lib/application/fitment/shared-quota.ts | shared-fitment-quota 测试、quota-fixture、既有验证脚本 | B3 把脚本和测试导入改到 domain/infra/DI 的相应公开入口，无调用后删除；不改变额度或凭据 |
| lib/application/fitment/vehicle-application-data.ts | 原 vehicle-application-data 行为测试 | 测试改为 infrastructure/vehicle-data 公开入口且其他调用清零后删除；不复制 SQL 映射 |
| lib/application/fitment/vehicle-lookup-timing.ts | 原计时行为测试 | 调用方统一 observability 公开入口后删除 |
| lib/queries/public-vehicle-catalog.ts | 旧 vehicles makes/models/years 和 B5/B6 服务端选择重建 | B3/B5/B6 入口改为注入用例或装配接口后删除；保留原缓存作用域 |
| lib/queries/vehicle-catalog.ts | 旧 wiper-fitment、vehicle-product-fitment 查询、选择重建 | B5/B6 迁移其余索引/适配读取后删除；配置查询已延迟转交 DI，纯工具测试不加载服务端装配 |
| lib/vehicle-catalog-display.ts | finder、目录/雨刷查询、显示测试 | B5/B6 调用方改到 domain/vehicle 公开入口后删除 |

旧 vehicle-catalog-api.ts 已无生产调用，原六项安全测试已接到新用例/适配器并保留全部拒绝/字段裁剪/额度断言，因此直接删除旧实现。home finder 与 V5 测试的源码接线断言随实际位置更新，保留 SQL 作用域、active/published 和有界读取要求；这些检查只作补充，不替代新增行为测试。

## 数据与发布边界

本批不需要数据库迁移，没有提交、推送、部署或生产数据写入。没有运行真实订单、付款、越权写入或生产并发实验。B3 的 grant/search_path/缺来源登记和 B2 的商业数据缺口保持待办。Middleware 构建体积由 B0 的约 92.4 kB 增至约 110 kB，包含额度边界的现有 zod 校验；真实 Edge 延迟与入口 HTTP 复验归 B3/B9，不能用本地行为测试替代。

B1 的通过范围是本试点、门禁和退出清单，不是 B2–B9、真实数据库并发、支付 E2E 或正式发布放行。实际最终命令与结果见本地执行记录。
