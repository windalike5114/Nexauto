# 单前雨刷正式商品与车型归属发布

## 常规商品

WPFP0021、WPFP0024、WPFP0026、WPFP0028 分别为 21、24、26、28 英寸单前雨刷。参考价 NZ$45，售价 NZ$27；每件占用一支对应长度的仓库库存。商品不依赖黑五活动开关，不设置活动到期下架，不参加双前套装组合价。

黑五结束后继续保留商品、适配关系、库存配置、可见状态与购买入口，价格继续使用商品自身的 27/45 配置。测试覆盖活动开始前、活动期间及活动结束后。

## 25 条车型归属修正

- DA_/DE_、UA_ 的 MPV 归入现有 C4 GRAND PICASSO；UD_ 归入现有 C4 PICASSO。
- 4B11 的两条 SUV 配置归入现有 C4 AIRCROSS。
- 170.435、170.445、170.447 的 Convertible 归入现有 SLK。
- 17 条与正确主库配置完全相同的记录归并，原 ID 保留为 inactive 历史记录并留存映射。
- 8 条已有年份分段保留原 ID 并修正所属车型；4 条覆盖宽年段的重复记录归档。保留各分段的卡口差异，不把不同卡口合成一条全时期映射。
- 年份明细、商品与参考件关系及其状态均保留；无客户车辆或订单引用需要迁移。回读对比包含未变的同范围记录。
- 21 个重复 application、154 个重复 application-year 从有效分母移除，表示主库去重，不表示新增适配覆盖。

Picasso 的前 32/30、后 14 依据对应 MPV 来源核对；Grand Picasso II 使用已有 OG 第 465 行的前卡口 1。Aircross 保留正确车型已有的 24/21/10；SLK 保留 22/22 且不推荐后刷。原错归属下的证据和审核记录不删除。

主要身份依据为 [Motorservice 厂家目录](https://www.ms-motorservice.com/MediaAssets/2360531_pg_bf_50003865_web.pdf)、[MANN-FILTER 厂家目录](https://www.mann-filter.com/content/dam/website/mann-filter/mann-filter-com/de/dokumente/MANN-FILTER_PKW_Katalog_2020_21.pdf/_jcr_content/renditions/original./MANN-FILTER_PKW_Katalog_2020_21.pdf) 及 [Mercedes-Benz 服务技术资料](https://www.slkclassic.de/reifenfelgen.pdf)。前后刷补证及原始供应商行见 `outputs/single-front-release-20261108/identity/`。

## 发布与回滚

本轮从已验证的黑五临时和正式发布源分别合入单前商品代码，保留两者原有的活动开始日期差异。只纳入本轮相关文件及必要依赖，不发布工作区中无关的 SEO、分页等修改。两套源均须通过类型、lint、测试、架构、领域与应用覆盖率及构建，并核对云端文件指纹。

先发布支持 front_single 的代码并同步定时正式版本交接，再公开四款商品。既有黑五切换不得回到不支持单前的旧代码；活动结束也不得隐藏这四款常规商品。

应用回滚先隐藏四款，随后切换到兼容版本；不得重置库存、修改历史订单或删除已售商品。车型归属回滚脚本有数据变更及订单引用保护，位于 `outputs/single-front-release-20261108/identity/rollback.sql`。完整备份、回读、覆盖口径、门禁和发布结果均存放在该次输出目录；最终状态以 `completion.json` 为准。
