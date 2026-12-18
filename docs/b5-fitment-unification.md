# B5 适配规则归一：本地实施与验收

2026-10-30 用户最终澄清（覆盖下文历史卡口、组件及确认要求）：卡口跟随雨刷表已有的 application → 雨刷配置映射，归属 `vehicle_catalog_wiper_fitments` 的 `(application_id, wiper_configuration_id)` 关系。该映射保存 `front_connector` / `rear_connector` 两个可空属性；同一 application 的不同雨刷映射各自保存卡口，不往通用车型库 `vehicle_catalog_applications` 增加卡口字段。不设卡口库存、独立安装位置或人工选择步骤，不要求顾客确认。前片司机/乘客位置仅用于散片长度；不再将司机/乘客卡口字段作为当前适配属性。缺失属性不影响已有车型长度匹配，不推断或补录卡口值。完整前对、前后独立、车型成员覆盖、长度和安装位置冲突及库存校验继续执行。此项修正已完成生产发布，结果见下文。

新增迁移 `20261029192324_wiper_application_connectors_no_stock.sql` 添加两个属性，移除未来组套的卡口库存映射，并在数据库拒绝新建非散片仓库单位及非必要散片组套组件。旧库存流水、预占冻结组件、订单历史卡口列保留；新履约表单及写入用例只修改状态和备注，不再编辑卡口。旧 `connector_status` 列暂用于既有订单履约状态存储，界面不再将其作为卡口选择步骤，避免破坏支付、退款及历史订单。

发布须先应用增量迁移，再部署使用新属性的代码。回滚代码时保留新增可空列及库存约束，不回滚已付款订单、冻结组件或库存流水，也不恢复新的卡口库存需求。本地验收证据位于 `outputs/wiper-application-attributes-20261030/`，本次生产发布证据位于 `outputs/wiper-mapping-release-20261030/`。

最终本轮验证：708 项测试、类型/lint、679 文件架构零违规、领域和应用层覆盖率及构建门禁全部通过；最终完整迁移 8 项检查、库存事务回归 29 项通过。同一 application 的两条不同雨刷配置可分别保存前/后卡口；通用车型 application 无新增卡口列。证据汇总为 `outputs/wiper-application-attributes-20261030/summary.json`。原 B4/B7 冻结迁移哈希保持不变；本机测试服务已停止。

生产发布（2026-10-30 NZDT）：用户批准“上线新版本”后，重新完成七项代码门禁；生产迁移成功后，将候选 `dpl_8jFkrgUaNnHFFjgTTYB7q6uCgquV` 提升到 nexautoparts.co.nz 与 www.nexautoparts.co.nz。1645 个远程文件哈希一致，候选 12 项、提升后 10 项、额外 HTTP 11 项检查通过。当前 HONDA CIVIC 实际页面显示 Fits your selected vehicle；零库存组合显示 Out of stock 且禁止购买；真实 Turnstile 选车仍正常。订单、明细、库存、冻结组件、通用车型库和原雨刷映射内容指纹均未变化，未创建真实支付。新部署错误日志扫描为 0，没有新增安全告警。

平台迁移记录版本为 `20261029195619`，逻辑名 `wiper_application_connectors_no_stock`，对应本地文件 `20261029192324_wiper_application_connectors_no_stock.sql`，SHA256 为 `0bc3451deda6ec050568d1d4ae366acd1d00cbf88ac0bcaf30d65244bef963a7`。沿用本项目平台迁移的版本映射记录，后续需按逻辑名及内容哈希核对，不能再次盲目推送同一迁移。兼容代码回滚目标为 `dpl_Beb4U3A9RHvFdaLPML9fGZoUCpML`；保留新增可空属性和库存约束。完整发布结果为 `outputs/wiper-mapping-release-20261030/summary.json`。

2026-10-28。本轮按原计划执行 A33–A39 的规则、接线、只读抽样及本机页面验收。B3 仍有运行观察条件，B4 保持冻结；本轮未发布应用、迁移或适配数据，未创建订单、支付会话或付款。

## 实现与边界

新增 `src/domain/fitment`，统一友好车型分组、共享描述、成员选择、覆盖状态、安装位置及雨刷配置规则；`lib/vehicle-variants.ts` 和位置 helper 仅保留兼容导出。领域层沿用共享 VehicleApplication 身份，没有建立第二套车型或商品库。

`src/application/fitment` 编排所需证据；`src/infrastructure/fitment` 读取当前已发布、当前候选范围内的关系，经 zod 校验、有稳定排序的分页及上限保护后映射；具体仓储仅在集中 DI 装配。保留每一条雨刷配置，不取嵌套配置或重复位置中的任意首条。重复位置、非法长度和存储故障受控失败。

车型应用接口新增经 schema 校验的服务端分组 DTO：id、name、applicationIds。客户端以返回的分组做展示与代码筛选。已知字段继续使用兼容的组键；空白、Unknown、未指定车身/驱动/发动机不能把无关记录合并。共享描述只展示全部成员一致的内容，重复可见标签以完整、排序的身份信息区分，不由第一位成员决定。

新购物车快照同时保存组键和当时的 applicationIds。恢复时只能在当前分组内解析这些成员，不能扩大为新增成员或整年车系；任何已删除成员、矛盾 ID 或失效组都会失败。组键依赖的显示标签改变时允许明确重选，未以模糊标签恢复。旧的仅有组键、没有成员的购物车快照在结算时要求重新选车，避免无法确认原候选范围。当前全局选车仍要求精确配置。

目录、详情及结算使用同一个 fitmentAccess 与同一组位置/覆盖规则。确认适配要求全部候选有证据；部分候选为 conditional；没有关系为 not-listed，不代表已证实不适配；读取失败单列 unavailable 或页面读取错误，不给绿色确认。

刹车片的证据按同一 applicationId、同一 product variant 和要求的全部安装位置合并；不同 SKU/不同车型的前后关系不能互补成确认。已发布 both 可满足前后要求。保持真实商品售卖单位、SKU、价格、GST、库存默认 999 和商业可售策略。

雨刷前片要求同一配置中的完整前对，不把分散的单片拼成一套；商品长短尺寸可无序匹配，但冲突判断保留司机/乘客位置及连接条件。前对与后片分别核验，后片长度不同不自动否定相同前对，也不把前对适配套用到后片。详情规格以 Long blade / Short blade 描述组套，避免把长短 SKU 当作固定左右安装事实。

## 卡口预留（用户本轮指示）

卡口后续补录，当前保留可选字段，不编造数值、不修改生产配置：

- 已有数据库字段 `wiper_configuration_blades.connector_type` 保持 nullable。
- 读取 DTO 保留 driverConnector / passengerConnector / rearConnector，缺失为 null。
- 商品规则预留可选 supportedConnectors；内部商品适配输入可从 attributes.supported_connectors 接入。
- 尚无连接信息或商品支持声明时保留已发布的长度匹配，结果为 conditional，明确需要确认雨刷臂连接；不以缺字段删除知识，也不把尺寸相同直接作为卡口确认。
- 将来补录车辆卡口及商品支持范围后，同一规则可自动得到确认结果；仍需车型成员覆盖和配置无冲突。未来商品数据来源的装配应随正式字段补录一起完成，当前没有声称已核实全套卡口兼容性。

`ProductVehicleFitment` 区分四种结果并显示条件。目录、雨刷详情、完整购物车和结算页保留相同条件。购物车/结算页面明确标明“加入时的兼容结果”，付款提交前由服务器重建证据；这不等于购物车价格刷新接口已经实时刷新适配。客户端伪造 fits 不影响服务器判断；无车型选择的手动 SKU 购买仍可继续，但服务器清除未经确认的适配标识。

后片在结算校验中加入独立的可信后片商品输入，按后片长度和连接关系核验。原邮件、支付、供应和库存流程没有因本批改写。

## 验收

本轮完整证据位于本机忽略目录 `outputs/b5-fitment-20261028/`。

| 项目 | 结果 |
|---|---|
| npm run verify | 退出 0；全量 547/547，0 失败/跳过；类型、lint、构建通过 |
| 架构门禁 | 367 文件，0 违规；domain/application 无框架及数据库依赖 |
| domain 覆盖率 | 行 98.31%、分支 96.40%、函数 99.19% |
| application 覆盖率 | 行 100%、分支 96.69%、函数 100% |
| B5 针对性规则 | 11 个场景，含 A33–A39、可选卡口、数据库映射、真实 Supabase SDK 的合成传输及服务端 DTO |
| 既有与新增适配检查 | 首轮 32/32，随后纳入全量门禁；更新原接口合同测试以包含服务端 groups |
| 本机浏览器 | 5/5；目录有尺寸候选 → 详情 conditional → 购物车保留条件 → 结算保留条件；保存车型的服务端分组完成加载；临时购物车恢复为空 |
| 只读生产抽样 | 发布关系的司机/乘客/后片分别 430/418/338 条，其卡口非空数均 0；保存 5 个多配置应用样本，未把“多个已发布关系”一律称为冲突或覆盖提升 |
| B4 冻结 | 原迁移 SHA256 `1e5e519116266f9a4e250ed38ea3a6a3160bf31daa73bba56c951368664cd533` 不变；生产 checkout_attempts 不存在，生产迁移总数仍为 3 |
| 生产边界 | 正式部署仍为 dpl_HyCwRMMYqxVNYZ2jYfi35Ykt3rZo；本轮 B5 没有发布 |
| git diff --check | 退出 0；全部既有未提交修改保留，无 commit/push |

关键记录：verify-final.log、browser-acceptance.json、wiper-condition-preview.png、production-evidence-audit.json、b3-production-status.json、production-boundary.json。

## 尚未关闭的发布条件

这些证据支持 B5 本地实施和所列场景，不能代替完整候选环境的实际仓储、故障注入和发布验收。A33–A34 为规则测试加一个车型页面抽样，不是全车型身份审计；A35 的故障验证为隔离适配器/单元边界，没有向生产注入故障；A37 的卡口数据仍待用户后续补录；A38 未执行真实重导入，已测试成员增删、标签变化及明确重选；A39 浏览器走到结算页，未触发 Stripe。B4 的真实 Stripe 测试模式流程仍未执行。B5 发布继续等待 B3 门禁，不以本地通过宣布总体放行。
