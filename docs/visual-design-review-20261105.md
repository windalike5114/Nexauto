# NexAuto 全站视觉评审与实施方案

日期：2026-11-05（新西兰时间）｜状态：方案待确认，未实施页面修改

Claude 已完成19批设计评审，Codex 已核对关键源码与稳定截图。建议保留品牌与现有交互，优先解决遮挡、页面容器和金额表达，再统一交易路径与内容模板。

## 评审覆盖

已盘点34个路由模式：29个前台路由有代表截图或别名重定向证据，4个后台路由仅覆盖保护页/重定向或源码，1个营销技术路由排除视觉重设计。保留67个截图文件（含补拍和交互状态），按模板只展示代表样本。

| 页面类型 | 路由 | 证据与限制 |
|---|---|---|
| 首页 | `/` | 中段分类与页脚有补拍，见证据图库。 |
| 目录与车型搜索 | `/shop`、`/parts` | 四类商品共用目录模板；快速/专业及锁定精确确认另采样。 |
| 历史目录与促销入口 | `/parts/wipers`、`/parts/[category]`、`/promotion` | 已确认跳转到现有目录或促销，不另设计重复页面。 |
| 滤芯详情 | `/oil-filters/[sku]` | NOF1818 代表；保留SKU、cross-ref与规格/适配。 |
| 刹车片详情 | `/brake-pads/[sku]` | NBP1537 代表；长标题、安装位置和适配模块。 |
| 雨刷详情 | `/wipers/[sku]` | WPFP1824 代表；加载后的商品图已复核。 |
| 灯泡详情 | `/bulbs/[sku]` | NBL5001 代表；技术属性分组需去重复。 |
| 通用组合商品与促销 | `/products/[id]`、`/specials` | 组合商品与单值规格按钮保留独立评审。 |
| 购物车与侧栏 | `/cart` | 另有空车及桌面样本。仅在独立本地会话添加两件商品，未下单。 |
| 结算 | `/checkout` | 匿名空白地址表单；未输入真实个人信息或提交支付。 |
| 取消与支付结果 | `/checkout/cancel`、`/checkout/success` | 结果页只覆盖无有效支付凭据的待确认状态；真实付款成功态未采样。 |
| 账户登录、注册与找回 | `/account` | 登录后Dashboard/Orders/Rewards/Garage/Addresses/Settings仅源码评审。 |
| 联系与常见问题 | `/contact`、`/faq` | 未发送询问或重置邮件；保留必要字段与错误提示。 |
| 博客与文章 | `/blog`、`/blog/[slug]` | 重复文章取一篇雨刷尺寸指南，作为长文模板代表。 |
| 政策说明模板 | `/shipping`、`/returns`、`/warranty`、`/privacy`、`/terms` | 五页均留有桌面记录，Claude以Shipping/Returns作重复模板代表；不更改条款。 |
| 公司与政策导航 | `/about`、`/policy` | 关于页信息层级与政策卡片布局。 |
| 安装指南中心 | `/wiper-installation-guides` | 16组编号映射不变；表格与卡片的重复呈现需要收敛。 |
| 后台 | `/admin`、`/admin/inventory`、`/admin/orders/[id]`、`/admin/customers/[id]` | 仅登录保护状态/库存入口重定向可见；后台运行态和详情仅按UI源码评审，待登录并脱敏补证。 |
| 技术路由 | `/tracking/meta` | 营销追踪载体，不作为客户页面重新设计。 |

## 设计方向

- 保留 #1b1f24 / #51606f / #D71920 品牌色；绿色适配成功与琥珀色待确认状态继续保留。
- 统一间距与字重层级；减少重复眉题、卡片套卡片和同义金额，保留必要状态、字段与无障碍信息。
- 尽量改共享展示组件，优先使用现有新组件接口；不扩展旧API适配层，不引入新依赖。
- 先处理购买路径与移动端，再处理内容页，最后补后台运行态；不改选车、适配、库存、优惠、支付与反爬规则。

## 拟实施顺序

### 批次 A：基础布局与购买信息

优先解决遮挡、购物车容器、金额重复及移动端首屏堆叠。

范围：V01、V02、V03、V04

### 批次 B：选车、详情、购物车与结算

统一交易路径的信息层次，保留现有状态机和计算。

范围：V05、V06、V07、V08、V09、V10、V11、V18

### 批次 C：首页内容、指南与品牌收尾

收敛重复卡片、阅读节奏、指南索引与细节。

范围：V12、V13、V14、V15、V17

### 批次 D：后台和登录后补证

单独采集脱敏运行态后定稿，不用源码推断冒充截图验收。

范围：V16

## 具体方案与可行性

### V01 · P1 · 消除浮动奖励入口对表单与购买区的遮挡

**观察**：固定在左下角的奖励入口覆盖选车字段、联系表单及购物车数量控件，多个页面复现。

**方案**：采用统一的展示策略：编辑表单、菜单/抽屉展开时不显示悬浮入口；在现有页头/购物车优惠区保留明确可达的奖励入口。营销同意条保留独立高层级与拒绝选项。

**Codex 可行性**：可行。集中处理 WelcomeRewardWidget 与现有 CartReward/菜单展示状态；不改领取、折扣、埋点或用户奖励状态。只移动浮钮或加main底部padding不能解决滚动中遮挡，故不采用该单一修法。

**涉及文件**：`components/welcome-reward-widget.tsx`、`components/cart/promotions.tsx`、`components/site-header.tsx`

**验收**：390/768/1280/1440宽度，菜单、抽屉、选车及表单聚焦时无控件遮挡；奖励入口仍能触达；Decline/Allow等权且偏好入口保留。

**截图**：[shop-mobile](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/screenshots/shop-mobile.jpg) · [contact-mobile](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/screenshots/contact-mobile.jpg) · [cart-filled-mobile](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/screenshots/cart-filled-mobile.jpg)

### V02 · P1 · 补齐购物车与空状态的页面容器

**观察**：购物车主内容贴左、几乎通栏，未与全站页头留白对齐。源码使用 container-shell，但全局样式和Tailwind配置均未定义它。

**方案**：替换为现有 max-width 与响应式左右留白组合，统一空车和空结算的对齐；状态页保持清晰标题与单一主操作。

**Codex 可行性**：可行，仅展示层。直接让调用方使用规范容器样式，不新增为了兼容旧类名的全局适配。

**涉及文件**：`components/cart/screen.tsx`、`components/checkout/screen.tsx`

**验收**：桌面与页头外边距协调，390宽左右留白至少16px；空车、满车、空结算均无贴边或横向溢出。

**截图**：[cart-empty-desktop](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/screenshots/cart-empty-desktop.jpg) · [cart-filled-desktop](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/screenshots/cart-filled-desktop.jpg)

### V03 · P1 · 结算与完整购物车只强调一次最终应付金额

**观察**：无优惠时 Subtotal / Order total / Grand total 三行同额；GST夹在金额行中，容易误解为另加税费。

**方案**：展示小计、真实发生的优惠、运费和一次 NZD 最终总额；将 Includes GST 金额作为总额附注。复用侧栏已较清楚的金额展示规则。

**Codex 可行性**：可行但必须逐项核对优惠组合。Order total在现有计算中对应折扣前金额，不能机械删除所有中间金额或重新计算；只调整展示取值与条件，不改定价/优惠/支付载荷。

**涉及文件**：`components/cart/summary.tsx`、`src/interface/cart/presentation.ts`、`components/checkout/screen.tsx`

**验收**：无优惠、雨刷组合、欢迎奖励、优惠码及零元下限场景，所有应付金额与当前逻辑一致；优惠、含税额、币种及运费完整保留。

**截图**：[checkout-summary-mobile](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/screenshots/checkout-summary-mobile.jpg) · [checkout-form-desktop](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/screenshots/checkout-form-desktop.jpg)

### V04 · P2 · 压缩移动端导航、首页头图与选车的堆叠

**观察**：移动端首屏被顶栏、搜索、分类、标题带与四行选车字段占满，目录结果区被推到较下方。

**方案**：缩短移动搜索占位文字，收紧顶栏与标题带；首页头图降低高度但保留主入口；选车优先采用适合短字段的两列网格，长版本可占整行。目录沿用现有移动筛选入口。

**Codex 可行性**：可行。先做尺寸/网格调整，不默认把选车功能折叠隐藏，也不新增一套搜索。若仍需默认折叠，作为另一个交互决策确认。

**涉及文件**：`components/site-header.tsx`、`components/home-hero-carousel.tsx`、`components/vehicle-finder/fields.tsx`、`components/catalogue/browser.tsx`

**验收**：390宽下标题、搜索与选车入口清楚；触控区域不缩小；1440宽第一屏能看到更多有效商品信息；快速/专业切换保持选择。

**截图**：[home-mobile](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/screenshots/home-mobile.jpg) · [shop-mobile](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/screenshots/shop-mobile.jpg)

### V05 · P2 · 精确车型确认突出可编辑范围和取消操作

**观察**：四个锁定字段与三项专业字段纵向占用较多，Cancel与Clear vehicle同为红色描边；读屏会遇到外层与sr-only内层双标题。

**方案**：锁定字段保持灰色不可选并收紧排版；Series/Engine/Variant与锁定信息用间距分组。Cancel使用中性样式，Clear保留明确的次要破坏性入口；为嵌入式表单复用外层区域标题。

**Codex 可行性**：可行。双标题是读屏层级问题，不是视觉上出现两个标题。保留 disabled、状态机、版本范围、模式切换和取消恢复；不加入强制二次确认或解锁身份字段。

**涉及文件**：`components/vehicle-selection-bar.tsx`、`components/vehicle-finder/form.tsx`、`components/vehicle-finder/fields.tsx`

**验收**：只允许在原简化版本内补充专业字段；Cancel不改变原车，Clear才重新选车；区域标题不重复播报。

**截图**：[live-refine-desktop](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/screenshots/live-refine-desktop.jpg) · [live-refine-mobile](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/screenshots/live-refine-mobile.jpg)

### V06 · P2 · 四类商品详情采用一致的购买信息层级

**观察**：型号/长车型串、属性小卡、价格与适配入口在不同详情模板中的顺序和字重不一；灯泡长标题显著拉长购买区。

**方案**：统一为商品名、必要型号/尺寸、SKU与cross-ref、价格/库存状态、适配状态、数量与加购；大段车型枚举降为次级规格。雨刷整合重复适配入口，仍指向现有选车。

**Codex 可行性**：可行。共享展示结构通过props收敛，沿用各类商品已有购买用例和状态；不强制所有有货商品增加新库存数字，也不删除必需技术信息或新增卡口确认。

**涉及文件**：`components/oil-filter-product-view.tsx`、`components/brake-pad-product-view.tsx`、`components/bulb-product-view.tsx`、`app/wipers/[sku]/page.tsx`、`components/product-vehicle-fitment.tsx`

**验收**：SKU/cross-ref可见；明确适配状态；零库存Out of stock且不能加购；滤芯/刹车片/灯泡/雨刷原有可购行为不变。

**截图**：[filter-desktop](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/screenshots/filter-desktop.jpg) · [brake-desktop](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/screenshots/brake-desktop.jpg) · [bulb-desktop](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/screenshots/bulb-desktop.jpg) · [wiper-desktop](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/screenshots/wiper-desktop.jpg)

### V07 · P2 · 组合商品的单一属性改为静态规格

**观察**：Bundle/Fitment/Voltage只有一个取值却展示为深色选择按钮，说明性文本也像必须选择的选项；价格在标题和面板重复。

**方案**：仅单值属性改成紧凑规格行，多值保留真实选择器；选中变体价格只设一个主位置，SKU和库存相邻。

**Codex 可行性**：可行，保留原selected属性与变体匹配，不改变SKU定位。不能仅凭某一页单值就删除所有商品的变体选择。

**涉及文件**：`components/product-configurator.tsx`、`components/product-detail-content.tsx`

**验收**：单值属性不再形成无效Tab停靠；多变体商品仍能选择、联动价格与库存；组合金额保持原值。

**截图**：[bundle-desktop](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/screenshots/bundle-desktop.jpg)

### V08 · P2 · 完整购物车沿用紧凑侧栏的信息筛选

**观察**：完整购物车仍堆叠规格标签，其中有空值；与已优化侧栏的紧凑行风格不一致。

**方案**：删除空值规格和重复的泛型属性标签；每行优先名称、SKU、车型/必要规格、数量、移除、行金额。统一一次换车入口和数量控件尺寸。

**Codex 可行性**：可行。按实际已保存属性挑选展示，不丢弃vehicle_selection或其他业务载荷。商品名刚加入与服务端刷新后的差异需先核对，暂不以视觉层强改数据名称。

**涉及文件**：`components/cart/line-parts.tsx`、`components/cart/line.tsx`、`components/cart/actions.tsx`、`components/cart/drawer-line.tsx`

**验收**：无空值标签；侧栏与完整车中的数量、删除、适配状态均可见；商品持久化和库存重核不变。

**截图**：[cart-filled-mobile](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/screenshots/cart-filled-mobile.jpg) · [drawer-mobile](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/screenshots/drawer-mobile.jpg)

### V09 · P2 · 移动结算提前呈现总额并优化字段排列

**观察**：移动端总额在整张地址表单后，桌面联系方式排列留下不均匀空位。

**方案**：在结算表单上方提供同一订单汇总的紧凑展开入口，默认显示最终NZD金额；桌面按Email/Phone、收件人、地址分组；只保留一个支付主按钮。

**Codex 可行性**：条件可行，需要控制信息只有一个来源，避免两份可交互汇总或双支付按钮；折叠不能重挂载导致地址丢失。

**涉及文件**：`components/checkout/screen.tsx`、`components/checkout/delivery-fields.tsx`、`components/checkout/use-delivery.ts`

**验收**：390宽首屏能看到金额，展开可看明细；表单值、地址搜索、校验与付款调用保持；仅一处提交入口。

**截图**：[checkout-form-desktop](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/screenshots/checkout-form-desktop.jpg) · [checkout-form-mobile](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/screenshots/checkout-form-mobile.jpg) · [checkout-summary-mobile](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/screenshots/checkout-summary-mobile.jpg)

### V10 · P2 · 支付结果文案与真实状态一致

**观察**：待确认状态的面包屑仍为Order confirmation；取消页的状态眉题与标题分离，结果页按钮组间距不足。

**方案**：结果页统一中性面包屑 Payment status；取消页由H1直接表达取消，删除重复眉题；按钮组使用明确间距与移动端堆叠。

**Codex 可行性**：可行，仅状态展示。保留未确认提醒及避免重复付款的说明；不更改paymentConfirmed或订单状态判定，不把pending改成success。

**涉及文件**：`src/interface/navigation/breadcrumbs.ts`、`app/checkout/cancel/page.tsx`、`components/checkout/receipt.tsx`

**验收**：待确认、已确认、取消分别正确；无有效凭据不显示成功或虚构订单；所有链接与购物车保留行为不变。

**截图**：[checkout-cancel-desktop](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/screenshots/checkout-cancel-desktop.jpg) · [checkout-status-desktop](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/screenshots/checkout-status-desktop.jpg)

### V11 · P2 · 账户模式清楚命名，错误与必填语义保留

**观察**：Create含义不完整；重置密码仍沿用登录/注册切换头，当前流程不够明确。

**方案**：Create改为Create account；重置态使用简洁Reset password标题；现有按钮加正确选中语义与焦点样式。

**Codex 可行性**：可行。采用简单按钮状态即可，不为样式引入完整Tabs框架；现有autocomplete与密码最小长度已存在，不重复重写。

**涉及文件**：`components/auth/form.tsx`、`components/forms/text-field.tsx`、`components/account/page-content.tsx`

**验收**：三种模式标题清楚、键盘可用、切换不丢无关状态；登录/注册/找回规则、提示与邮件行为不变。

**截图**：[account-login-desktop](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/screenshots/account-login-desktop.jpg) · [account-signup-desktop](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/screenshots/account-signup-desktop.jpg) · [account-reset-mobile](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/screenshots/account-reset-mobile.jpg)

### V12 · P2 · 首页四个品类与帮助入口分层

**观察**：四个实际品类与Need Help同等大卡形成3+2排布，帮助容易被看作第五品类。

**方案**：桌面四品类一行，移动端两列；帮助作为独立窄横条或沿用后面的帮助区，不为补齐网格虚构品类。

**Codex 可行性**：可行，主要调整HomeCategories布局。是否合并重复帮助文案仅在保持原链接和服务事实的前提下处理。

**涉及文件**：`app/page.tsx`

**验收**：四类入口完整；桌面网格均衡；移动两列无截断；帮助入口与品类语义区分。

**截图**：[home-lower-desktop](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/screenshots/home-lower-desktop.jpg)

### V13 · P2 · 内容页统一阅读节奏，减少框套框

**观察**：InfoPage与About过多卡片边框，文章标题与正文边线不协调，FAQ链接重复说明操作。

**方案**：政策正文约68–72ch、稳定行高，章节靠标题和间距分组；About价值项用正确h3；博客卡片保留单一清楚的链接区域，文章头与正文网格协调。

**Codex 可行性**：可行。条款、FAQ、安全说明和公司事实保留原文；不把所有内容页强拉成全站1280px长行。短政策页默认不新增sticky目录。

**涉及文件**：`components/info-page.tsx`、`app/about/page.tsx`、`app/blog/page.tsx`、`app/blog/[slug]/page.tsx`、`app/faq/page.tsx`

**验收**：正文和条款无实质删改；标题层级正确；长文可读；不为精简辅助标签删除核心内容。

**截图**：[shipping-desktop](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/screenshots/shipping-desktop.jpg) · [about-mobile](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/screenshots/about-mobile.jpg) · [article-desktop](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/screenshots/article-desktop.jpg) · [faq-desktop](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/screenshots/faq-desktop.jpg)

### V14 · P2 · 安装指南只保留一套主要索引呈现

**观察**：右栏表格min-width760px却放在窄网格，产生嵌套滚动；同16组内容又完整重复为卡片。

**方案**：桌面使用全宽表格，移动使用卡片，断点下只让一种索引进入阅读/Tab顺序；指南编号和视频链接保持一致，安全提示保留。

**Codex 可行性**：可行，原表格与卡片均来源adapterReferences，同一数据不改映射；只收敛展示，不新增购买前卡口核验。

**涉及文件**：`app/wiper-installation-guides/page.tsx`

**验收**：01–16均可达，视频目标不变；390与1440宽无截断操作列；安全提醒仍可见，避免同组索引重复播报。

**截图**：[installation-desktop](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/screenshots/installation-desktop.jpg) · [installation-mobile](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/screenshots/installation-mobile.jpg)

### V15 · P3 · 统一商品卡、页脚和小控件的视觉细节

**观察**：白底产品图嵌灰底卡形成双框；页脚焦点环贴字、广告偏好另起浅色带；多处字重过重。

**方案**：产品图区域白底与一致留白；页脚链接焦点有offset，广告偏好入口视觉并入收尾；正文用常规字重，标题/金额/主按钮适度加强。

**Codex 可行性**：可行，现有黑白红与绿色/琥珀状态保持；不添加远程字体或新依赖。支付徽标需按真实支付配置另核，不因本次视觉评审自动移除。

**涉及文件**：`components/catalogue/product-card.tsx`、`components/site-footer.tsx`、`components/marketing`、`app/globals.css`

**验收**：SKU/cross-ref/Out of stock与sr-only文本保留；暗色页脚链接可辨、焦点清楚；营销选择与所有导航保留。

**截图**：[filter-cards-desktop](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/screenshots/filter-cards-desktop.jpg) · [footer-desktop](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/screenshots/footer-desktop.jpg)

### V16 · P2 · 后台与登录后账户在脱敏运行态补证后再定稿

**观察**：源码显示订单卡片金额/状态可能重复、后台筛选在lg断点密集；当前未登录，不能给出已验证的运行态结论。

**方案**：先以脱敏的真实测试账户采样Dashboard、Orders、Garage、Addresses、Settings、Rewards及后台概览/筛选/库存/订单/客户详情，再应用共享密度规则。

**Codex 可行性**：需补证。现阶段不删除禁用操作、不开启未实现功能、不改鉴权/库存/订单流程，也不上传真实客户资料。

**涉及文件**：`components/account`、`components/account-addresses`、`components/admin`、`app/admin`

**验收**：完成登录后桌面/移动脱敏样本和键盘回归，才关闭该批次；现有权限边界保持。

**截图**：[admin-access-desktop](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/screenshots/admin-access-desktop.jpg)

### V17 · P2 · 联系页将核心表单提前，减少重复提示

**观察**：移动端Location/Email/Hours卡片占据较大高度；部分占位文字重复字段名，Email展示为普通文本。

**方案**：联系信息收敛为紧凑列表，Email使用mailto链接；字段标签保持，移除同义placeholder，保留车型格式提示、可选状态、照片发送方式与发送结果。

**Codex 可行性**：可行，调整Contact布局与表单展示；不新增上传、在线客服或自动邮件流程，不删用户完成询问所必需的信息。

**涉及文件**：`app/contact/page.tsx`、`components/forms/contact-form.tsx`

**验收**：390宽下能更早看到表单入口；表单验证/发送逻辑与全部字段保持，联系邮箱可访问，浮层不遮挡。

**截图**：[contact-desktop](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/screenshots/contact-desktop.jpg) · [contact-mobile](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/screenshots/contact-mobile.jpg)

### V18 · P3 · 面包屑用简洁标签替代原始长slug

**观察**：通用组合商品面包屑直接显示h11-headlight-license-plate-bulb-bundle，移动端会占据较多空间。

**方案**：SKU详情保留SKU；通用slug末项使用简洁Product details，文章末项保留简洁Article或已验证短标题，完整内容标题放在H1。

**Codex 可行性**：可行，沿用现有安全路由映射即可；不让面包屑组件直接查数据库，也不为显示长标题新建接口。

**涉及文件**：`src/interface/navigation/breadcrumbs.ts`、`components/site-breadcrumbs/index.tsx`

**验收**：上一级链接可用，末项aria-current正确，长slug不挤占首屏；不增加重复标题。

**截图**：[bundle-desktop](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/screenshots/bundle-desktop.jpg) · [article-mobile](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/screenshots/article-mobile.jpg)

## 未直接采纳与暂缓

- **因DOM快照显示generic就重写所有折叠控件为button**：不采纳。源码已使用原生details/summary；只改善图标、触控区域和实测发现的问题。
- **把分类button全改Link来补当前项标记**：不采纳为必做项。分类button已带aria-current，且执行筛选状态导航；保留原机制。
- **删除商品卡View details以减少可见文案**：不采纳。它已是sr-only无障碍文本，视觉只显示箭头。
- **已选车后取消灰色锁定，允许重新选择身份字段**：不采纳。违背已确认的车型状态规则；只有Clear才重选，专业模式仅补充原版本内字段。
- **只移动浮钮或给main加底部padding即可保证不遮挡**：不足以解决。滚动中仍会覆盖中部控件，采用统一上下文展示与既有入口迁移。
- **所有短政策页新增sticky目录、每页新增步骤/说明卡**：默认不做。先减视觉层级，长页确有导航成本时再单独评估。
- **用初始灰色Make、空适配表或空商品图认定生产功能失效**：不下结论。存在本地保护/加载/动画状态；商品图稳定后已正常，其他未证实情况列补证。
- **直接删减Afterpay/钱包徽标或更改商品技术参数**：暂缓。源码已有card与afterpay_clearpay配置，实际钱包/账户能力另核；灯泡基座字段差异、商品名刷新差异另列数据审计，不在视觉层强改。

## 实施约束与验收

- 按 domain 接口 → application 用例 → infrastructure → interface/页面的既有边界实施；本方案大部分为展示组件调整，不新增业务用例或数据查询。
- 模块只通过公开index导出，组件只接收props或校验后的API数据；不让面包屑、卡片或样式组件直接读数据库。
- 保留已有未提交修改。优先替换旧展示入口，不扩展旧组件API适配层；不引入新依赖，不调整规则或基线绕过检查。
- 每批实现后重跑类型、lint、测试、架构、领域/应用覆盖率与构建，再覆盖桌面/移动关键交互；历史门禁结果不替代后续实现检查。
- 交易回归至少覆盖：Quick/Professional互切、原简化版本内精确确认、Cancel保留原车、Clear重选、SKU/cross-ref、零库存及雨刷组合库存、购物车数量/删除/刷新、优惠/GST/NZD、地址校验和支付状态。
- 本方案不包含发布或真实支付验收；B4/B7继续遵守原计划未关闭的门禁。

## 证据边界

- 独立本地评审环境使用现有生产构建，单独进程VERCEL_ENV=development且仅绑定127.0.0.1；没有修改生产配置。
- 本地生产构建缺少可信边缘网络身份，车型models查询未完成；不将其认定为线上故障。已选车锁定/精确确认另用3张上线页面补样，桌面1280×720、移动390×844，取消后保留原车型。
- 后台4个路由和登录后账户未采集真实运行态；仅保护页/重定向与脱敏UI源码评审。
- 真实支付成功态、真实缺货商品及错误提交态没有完整截图，本次不声称完成支付/库存功能验收。
- 这是视觉评审与实施方案，不是全站功能审计、无障碍认证或发布验收；页面实现尚未开始。

## 原始评审与采样

- [交互方案页](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/visual-review.html)
- [路由清单](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/route-inventory.json)
- [截图记录](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/screenshots-manifest.json)
- [Claude首轮结果](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/claude-results.json)
- [Claude补充结果](C:/Users/Sanli/Documents/nexauto/outputs/visual-audit-20261105/extra-results.json)

本次交付为评审与待确认方案。尚未执行页面改版；先确认批次A，再逐批实施与复核。
