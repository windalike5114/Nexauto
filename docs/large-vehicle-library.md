# 大型车辆车型库与搜索隔离

用户批准范围为筛选清单的 82 款加 ISUZU N，共 83 款。五款待定车型中只加入 ISUZU N；FIAT 600、FORD F-SERIES、VOLVO 850、VOLVO 940 留在普通库。面包车型（包括货运版）和皮卡的既有保留决定不变。

以 `scripts/catalog/large-vehicle-library-scope.json` 的精确 model ID 和品牌、名称为准，不用名称通配或吨位重新扩大范围。ISUZU N 按用户决定整系归类，包括其当前挂载的全部 application；这不是对其中每条记录的车型身份纠错。

## 数据边界

`vehicle_catalog_libraries` 定义 `standard` 和 `large_vehicles` 两个逻辑车型库。`vehicle_catalog_models.library_id` 决定整系归属，所有现有和未来 application 自动继承。不是新增 Supabase 项目，也不复制车型、application 或适配知识。

大型车辆维护入口为数据库视图 `large_vehicle_models`、`large_vehicle_applications`、`large_vehicle_application_years`，由服务端或数据库管理员使用；不新增公开浏览页面或匿名导出接口。application 视图包含完整基础身份、车身、发动机、吨位和原始状态，年份单独查询。雨刷、商品、参考号和来源仍按原 application ID 关联。

普通搜索 repository 只读取 `standard`。车型、年份、application 三层缓存使用新版本键；数据库的 `vehicle_catalog_search`、`vehicle_catalog_model_years`、`vehicle_catalog_index` 同样只返回普通库，防止其他搜索调用方绕过范围。保留现有 domain 接口、Result 用例、DI、API 校验和 Turnstile/限流。

不改变任何车型或 application 的 active 状态，不删除年份、适配知识、库存、订单、客户车库或历史快照。隐藏只针对搜索发现；已有业务记录保留原 ID。

## 发布和回滚

1. 应用 `large_vehicle_library` schema migration；所有车型初始归入普通库，兼容旧代码。
2. 运行 `node scripts/catalog/prepare-large-vehicle-library.mjs`，生成仅含 83 款的 SQL 和反向 SQL。生成过程不连接生产。
3. 发布前备份 83 条车型原始记录、三个搜索视图定义，记录 application、年份、各产品线适配和来源摘要。
4. 在事务中执行生成的 `apply-membership.sql`；品牌、名称、ID、83 款数量任何一项不符即拒绝。允许安全重跑。
5. 核对大型库所有 application、普通搜索零泄漏、四款保留车型和面包/皮卡示例仍可见；对比未修改数据摘要。
6. 通过全部当前质量门禁后部署候选，验证实际 API 后切换域名。

业务回滚先执行同次生成的 `rollback-membership.sql`，再回退网站部署并清理搜索缓存。schema 可保留，所有归回普通库的车型自动重新出现在三个数据库搜索视图中。若需要完全撤销 schema，应先回退网站代码、恢复备份视图定义，再删除新增视图、索引、列和 library 表；不得级联删除原车型或 application。

更改车型所属库时需要刷新车型、年份和 application 缓存（当前发布通过新缓存键完成）；不可仅更新数据后假定缓存立即失效。
