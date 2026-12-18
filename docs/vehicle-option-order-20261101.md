# 选车排序与发布（2026-11-01）

品牌和车型下拉框使用 Popular 与 Other 两组。根据用户最新指定，热门品牌依次为 Toyota、Mazda、Ford、Mitsubishi、Honda、Suzuki、Holden、Nissan、Subaru；Toyota 固定首位。其他品牌及车型的两个分组均按英文名称 A–Z 排序，数字采用自然顺序（例如 Series 2 在 Series 10 之前）。没有热门匹配时直接显示完整字母序，不显示空分组。简化版本、Series、Engine、Variant 同样按名称排序；年份保留从新到旧。用户提供的保有量数字不展示到顾客页面，不作为系统实时统计。

热门车型按品牌维护，例如 Toyota 的 Aqua、Auris、Corolla、Hilux、Prius、RAV4，Honda 的 Civic、CR-V、Fit / Jazz、Odyssey，以及 Mazda 的既有日规/国际车型名称组合。Volkswagen 的 Golf、Polo、Tiguan 也在其车型列表优先显示。

品牌置顶和车型置顶分别配置。后续补充了 Audi、BMW、Holden、Hyundai、Isuzu、Jeep、Kia、Land Rover、Lexus、Mercedes-Benz、MG、Mini、Peugeot、Renault、Skoda、SsangYong、Tesla、Volvo 的常用车型，Holden 按用户指令同时加入热门品牌。包括 Volkswagen 在内，18 个未置顶品牌具有独立的热门车型名单。BMW 按车型库既有系列名称 1、3、5、X3、X5 匹配，不新增 320 等细分车型；Holden 的 Captiva 5 / Captiva 7 也分别保留身份。

这次补充参考 [常见注册车型](https://autoshopper.co.nz/most-popular-cars-nz)、[Audi](https://autoshopper.co.nz/cars/audi)、[BMW](https://autoshopper.co.nz/cars/bmw)、[Lexus](https://autoshopper.co.nz/cars/lexus) 和 [Skoda](https://autoshopper.co.nz/cars/skoda) 的品牌资料，并逐项匹配正式只读 API 返回的真实车型名称。这是按品牌维护的展示优先级，不代表跨品牌总销量排名；没有可靠名单的品牌保留完整 A–Z，不随意把所有车型都标为热门。补充验收与发布证据位于 `outputs/vehicle-popular-models-20261101/`。

这是可维护的展示名单，不是实时销量排行。选择时参考了 [新西兰常见注册车型资料](https://autoshopper.co.nz/most-popular-cars-nz)，并通过正式只读 API 核对本机配置确实能匹配现有车型。热门名单只对返回的选项进行分组，绝不新增车型、合并身份、恢复已隐藏车型或改变适配数据；名称大小写、空格、连接符和已存在的斜杠别名不影响热门匹配。选项 ID、选中值及原始数组保持不变。

排序规则位于 `src/domain/vehicle-finder/option-order.ts`，通过模块公开入口导出；公共选择组件负责原生 optgroup 展示。首页、目录、全局选车、商品确认和账户车库继续共用 VehicleFinder。没有新增依赖、数据库迁移或生产数据写入。

本次发布同时包含上一轮尚未上线的编辑锁定、Quick → Professional 的范围限制、醒目的商品确认按钮和顶部面包屑。七项最终门禁、候选源码核对、关键流程及正式域名结果保存在 `outputs/vehicle-order-release-20261101/`，完成状态以该目录的最终记录为准。既有 B4/B7 托管测试与真实支付延期项继续保留，发布验证不执行真实支付。

回退使用发布前记录的兼容部署，不回退数据库：先核对 `vercel-before.json` 与 `promotion.json` 中部署 ID，再将两个正式域名恢复到发布前版本。本次不包含迁移或库存调整。
