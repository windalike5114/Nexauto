# 单前雨刷数据与商品接入 — 2026-11-08

## 本轮结果

- 161 个单前 application：21″ 26 条、24″ 107 条、26″ 6 条、28″ 22 条；覆盖现有车型库 927 application-years、207 model-years。
- 单前长度、前刷数量、前卡口与商品匹配已回读核对；25 个缺失映射已补齐，16 个奔驰双前错配已改为单前。
- 奔驰 C124/A124 四条车身疑点有 AMIO 目录对应记录。W210/S210 保留适用于澳新目录的 24″，不把 AMIO 的 650mm 规格直接覆盖到本地供应商 24″ 方案。
- Jaguar `ap_26b1bceec2b5fb2fa8b4` 保留 application ID 与 1994–1997 年段，将错配的 AJV8 powertrain 纠正到现有 AJ16S；修正前已核对无商品适配、参考件适配或订单项关联。
- 移除 23 条单前 Sedan/Coupe/Convertible 映射中混入的后刷推荐；原行保留审核状态，可回滚。
- 原排除清单中的 190 个双前 application 已明确标记两片并补齐已核实前刷长度，含上一轮已完成的 10 条厂家核对。每个 application 只有一条有效发布映射。

| 商品 SKU | 单片长度 | 原价 | 售价 | 扣库存 |
|---|---:|---:|---:|---|
| WPFP0021 | 21″ | NZ$45 | NZ$27 | front-blade-21 × 1 |
| WPFP0024 | 24″ | NZ$45 | NZ$27 | front-blade-24 × 1 |
| WPFP0026 | 26″ | NZ$45 | NZ$27 | front-blade-26 × 1 |
| WPFP0028 | 28″ | NZ$45 | NZ$27 | front-blade-28 × 1 |

四款实际数据库商品现为 `active=false / visibility_status=internal / checkout_enabled=false`。本轮没有切换线上部署，也没有更新黑五定时切换。现有散片库存没有重置；26″ 当时为 998，其余三种为 999。

## 分层与业务规则

- `domain/storefront-read` 定义单前 SKU、商品形状；`domain/fitment` 仅在适配关系明确 `frontBladeCount=1` 时匹配单前。副驾长度缺失不能推断为单前。
- `domain/inventory` 定义单片占用一支长度库存；同长双片仍占用两支。卡口继续属于 application—雨刷映射，不创建卡口库存。
- `application/wiper-fitment` 编排商品读取与匹配并返回 Result；`infrastructure/di/wiper-fitment` 装配；API 只校验请求、调用及映射响应。
- 详情、列表、购物车、服务端可信价格和订单后台均支持单前。单前不参加双前套装组合价，原价/售价使用 45/27；双前原价继续为 89。
- 使用项目已有单支图片。单图不显示轮播按钮；单前规格与 FAQ 明确一片装。桌面与手机验证使用独立本地合成数据，未冒充生产浏览器验收。

## 数据证据与边界

- 原始 `_C` SKU 或用户明确确认构成单前数量证据，原始 `_P`/`L_P` 不得当作空值。
- Toyota Ractis 28″ 使用用户补证；同一平台沿用保留 NexAuto 现有年份，不改写主库生产年份。超出来源年段的覆盖属于同代推断，不能称为独立厂家年份验证。
- 本轮双前修正只核对前刷。保留的后刷长度没有因此获得新的验证；Transit Custom 双后门两支后刷仍有既有建模限制。
- 原复核报告中 25 条双前车型归属标注问题没有在本轮迁移车型主库：C4 Grand Picasso/Picasso/Aircross 22 条、Mercedes SL→SLK R170 3 条。前刷长度按已核实平台证据修正；车型归属仍需另按共享车型主库流程处理。Opel 四条 H 代 Caravan 采用上一轮厂家证据，保留现有 application 年段。
- 本轮结论限于上述前刷结构与商品匹配，不代表全车型库、全部后刷或其他品类已完整核实。

主要补充依据：

- [AMIO 厂家目录 PDF，第 31–32 页](https://amio.com.pl/amio-wiper-blades-catalogue.pdf)，本地保留原 PDF 与对应文本。
- [Tridon NZ 雨刷目录，第 60 页](https://tridon.co.nz/databank/documents/CAT078--Wiper-LR.pdf)：W210 24″ 单前。
- [Jaguar Heritage 原厂历史资料](https://www.jaguarheritage.com/vehicle-collection/1994-jaguar-xjr-thrust-ssc-fire-car/)：X300 AJ16 与 1997 年 AJ-V8 换代。
- 原供应商、Chairman 平台桥接和上轮 10 条厂家证据均保留在本轮 `apply-plan.json` 及原复核报告中。

## 迁移与验收

迁移文件 `supabase/migrations/20261108042155_single_front_wiper_products.sql` 与生产迁移历史版本一致。添加单前商品形状与数量校验，允许单前 passenger 为 null，并将库存配置函数扩展为单片一支。函数为 SECURITY INVOKER，anon/authenticated 无执行权，service_role 有执行权。

验收文件位于 `outputs/single-front-rollout-20261108/`：

- `backup-manifest.json`：8 张相关表的完整备份，含 42,403 条原适配与 47,503 条 application。
- `apply-plan.json`、`plan-summary.json`、`staged-verification.json`、`after-targets.json`：351 条数据的计划与逐项回读。
- `matching-verification.json`：生产回读数据 1,594 次匹配检查；161 条单前正确匹配、190 条双前无单前误匹配。
- `transaction-verification.json`：预演回滚、正式应用、重复执行哈希不变、回滚方案事务演练后生产哈希不变。
- `browser-verification.json`：桌面及 390px 手机本地合成验收；两支单前合计 NZ$54，报价完成，双前原行为保持。
- `outputs/single-front-wiper-final-check-20261108/single-front-postgres.json`：独立本地 Postgres 的预占、付款入账、重复回调和退货恢复，均只占/扣/还一支；事务回滚，未创建真实支付。
- `outputs/single-front-wiper-final-check-20261108/final-gates.json` 及各日志：当前类型、lint、993 项测试、架构、领域/应用覆盖率及构建。末次单图 UI 改动另有当前类型/lint/架构复核。

## 发布顺序

1. 按本轮触及文件审查合并，保留工作区已有修改。不要直接发布整个未提交工作区；`release-base-differences.json` 显示另有独立 SEO、分页等修改。
2. 线上当前是黑五临时预览，另有正式版本定时切换。需把本轮代码同时合入临时与正式候选，保留各自活动时间行为；临时/正式源目前仅 `src/domain/campaign/index.ts` 存在有意差异。
3. 两个候选执行完整门禁和候选验证。同步正式版本切换交接，避免定时任务切回不支持单前的旧代码。
4. 新代码承接正式域名后，才在事务中将四款商品设为 public/active/checkout_enabled，并运行 `node outputs/single-front-rollout-20261108/verify-data.mjs --public`。
5. 复核正式域名桌面、手机的单前选车、列表、详情、购物车及订单路径。不得将本轮本地合成浏览器验收称为此项已完成。

禁止在旧代码仍接收流量时公开 front_single：旧读取器不能解析新商品类型，可能使整个雨刷列表读取失败。

## 回滚

应用回滚前先隐藏四款单前商品并关闭购买，再恢复上个应用版本；已有订单、库存流水和 offer 组件保留，不能重置库存或删除已售商品。

需要恢复本轮适配数据时，审查并执行 `outputs/single-front-rollout-20261108/rollback-data.sql`。它有后续改动保护，恢复原映射状态与 Jaguar 原身份；共享配置和新增兼容 schema 可保留。回滚脚本已在生产事务内演练并回滚演练本身，正式修正仍在。

本轮没有授权变更黑五活动、定时发布、密钥或套餐。B4/B7 托管隔离事项仍按既有豁免记录处理，没有将豁免表述为真实测试通过。
