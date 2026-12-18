# 首页与活动页车型购物入口（2026-12-06）

用户确认 `outputs/landing-fitment-preview-20261206/` 中的设计预览，随后明确要求：完全匹配默认关闭，完全匹配和可能匹配的商品优先，允许客户自行开启完全匹配。

## 最终行为

- 首页和 `/specials` 保留现有品牌、导航与活动素材，在活动首图之后共用车型选择与商品目录。
- 选车后留在当前页面，默认 All parts；Confirmed fits only 和 Deals only 均默认关闭。客户从带筛选参数的链接进入或刷新时，保留其明确选择。
- 默认无搜索词的商品顺序为：已确认适配、可能适配、未确认及其他状态。原有精确 SKU/交叉号搜索相关性规则保留。
- 商品分别显示 Fits your vehicle、Possible fit · check details 或 Fit not confirmed，不把缺少适配记录等同于不适配。
- 品类、完全匹配、Deal、搜索和规格筛选可以组合；类别数量、分页及客户端响应身份都包含 Deal 条件。
- Deal 以当前展示价格低于有效参考价格为准，不把仅因活动页面曝光的原价商品标成优惠。活动搭配条件与服务端定价规则保留。
- 筛选与分页保留当前 `/`、`/specials` 或 `/shop` 路径；筛选变化重置页码，刷新及浏览器返回仍可恢复 URL 中的条件。
- 无优惠结果时，Show all prices 只清除 Deal 条件，保留品类和其他筛选。
- 圣诞首图缩短；通用选车按钮不预设雨刮、灯泡或 Deal。普通 Weekly Deals 页面也复用同一入口。

## 实现边界

Deal 判断位于 `src/domain/catalogue/`，目录用例负责组合筛选，接口层校验参数和生成页面链接。沿用现有 DI、仓库、适配查询和经过校验的目录 API；展示组件不直接读取数据库。

当前项目为 Next.js 15.5.20、React/React DOM 19.2.7、Tailwind 3，未安装 Astryx Core。本次使用 Astryx CLI 查询布局原则，并沿用项目现有 UI，不新增依赖、StyleX、全局 reset 或 Tailwind 版本变更。

## 浏览器验证

在 `outputs/landing-fitment-preview-20261206/preview-source-*` 的独立源码副本中运行，替换的仅为该副本的外部数据装配和测试入口。主工作区业务源文件、生产数据库和外部营销服务均未连接到浏览器测试。

合成目录包含 30 项商品：3 项确认适配、1 项可能适配及 26 项未确认。此数据仅验证排序、筛选和分页，不代表生产适配覆盖率。截图中的数量和可能适配灯泡属于合成数据。

已实际操作验证选车、原地显示商品、默认两个开关关闭、完全匹配、Deal、两者组合、品类空结果及恢复原价、分页、浏览器返回、刷新保留条件，以及首页和活动页共享车型。

1280px 桌面与 390px 手机布局已检查；手机文档未出现横向溢出，浏览器控制台未发现错误。实际截图为 `implemented-desktop.jpg` 和 `implemented-mobile.jpg`。

## 验收证据

本轮完整代码门禁的原始输出见 `outputs/landing-fitment-preview-20261206/verify-final.log`；浏览器记录和最终检查状态见同目录 `acceptance.json`。不以设计生成图代替实际浏览器截图，也不以合成环境代替生产部署验收。

`astryx doctor --built .` 已执行，无 fail，保留两项 warn：仓库扫描包含历史 outputs 并达到扫描数量上限，以及现有代码使用原生元素、Tailwind/CSS 而未接入 Astryx Core。本次不宣称项目已完成 Astryx 组件迁移。

未部署、未提交 Git、未发送邮件、未触发真实付款，未修改车型或商品适配数据。
