# 全站视觉实施记录（2026-11-05）

执行依据：[视觉方案](visual-design-review-20261105.md)、[架构规范](architecture.md)、AGENTS.md。
用户批准 A → B → C → D，已按顺序实施。四批代码均通过完整当前门禁；A–D 界面验收已完成，D 的真实登录态只读页面与键盘回归已补齐。正式发布及原托管/支付门禁不在本次关闭范围。

全站规则：Avoid unnecessary secondary labels and descriptions. Let the layout do the explaining.
优惠继续展示：商品促销划线价、小计、实际优惠抵扣、最终应付总额。去掉重复总额和重复抵扣汇总；优惠计算、GST、NZD 及免运费逻辑未改。

## 实施范围

| 批次 | 方案项 | 已实施 |
| --- | --- | --- |
| A | V01–V04 | 奖励进入正常页头布局，输入/菜单/抽屉时隐藏；真实容器与边距；唯一应付总额及 GST；手机首屏紧凑化、选车两列 |
| B | V05–V11、V18 | 锁定字段与精确字段分组、手机版本跨整行；商品 SKU/cross-ref 与购买层级；单值属性改静态规格；购物车空属性过滤、数量触控区；手机结账折叠摘要；付款状态标题、账户表单和简洁面包屑 |
| C | V12–V15、V17 | 首页四分类；政策/About/文章阅读层级；安装指南桌面表格和手机卡片互斥；白底商品图、页脚焦点/偏好；紧凑联系信息和去重占位；展开箭头修正 |
| D | V16 | 会员订单去重；导航选中/焦点与邮箱换行；后台筛选 1/2/4 列、状态标签与语义表格；管理员保护页简化。登录后页面与键盘回归已补齐；另修正了商品编辑行在桌面和平板的按钮溢出 |

43 个现有界面/展示文件有本次变更，另更新了一个既有面包屑测试期望；没有新增依赖、修改鉴权、数据库、库存、订单或支付流程，也没有发布。
本次开始前已有 567 项未提交变更，保留了原工作区。范围哈希清单见 `outputs/visual-implementation-20261105/changed-files.json`，检查前状态与哈希另存同目录。

## 当前门禁

每批均执行 `npm run verify`：类型、lint、测试、架构、领域覆盖率、应用覆盖率、构建。A/B/C/D 最终日志均通过；每次普通测试及两次覆盖率运行均为 840 通过、0 失败，架构检查 714 文件、0 错误。

最终 D 登录态补修：领域层行/分支/函数覆盖率 96.08% / 92.76% / 97.08%；应用层 99.32% / 95.93% / 99.72%。Next.js 15.5.20 构建成功。
日志：`outputs/visual-implementation-20261105/batch-{a,b,c,d}-gates.log`；登录态补修最新日志 `batch-d-authenticated-gates.log`；结构化记录 `implementation-receipt.json`。

## 实屏与 Claude 复核

- A：手机选车、购物车边距及金额；浏览器确认输入时奖励隐藏，抽屉打开后奖励不出现。Claude 指出版本字段截短，B 已改整行并复验。
- B：Quick/Professional 可切换；组合商品单值字段为规格、一个选中价格；SKU/cross-ref；付款未确认/取消页；摘要展开保留已输入收件人，支付提交按钮只有一个。Claude 未发现阻断缺陷；其箭头问题在 C 修正。保留原生 details/summary。
- C：四分类；联系页 mailto 和全部字段；Shipping/About/Blog/文章；安装指南 1440 和 390 下均恰有 16 个可见视频入口、无横向溢出，16 条数据和视频地址保留。Claude PASS。
- D：真实组件 + 完全虚构的 `example.invalid` 资料在应用外渲染。320/390/768/1024/1280/1440 均无页面横向溢出；筛选 1/2/4 列，长邮箱换行；Orders 的 aria-pressed 为 true，8 个原禁用订单操作仍禁用；表格有 8 个 columnheader（含仅读屏 Actions）。Claude 组件级 PASS；Codex 随后完成真实登录态 19 个页面/栏目模板的桌面与手机检查（38 个视图），分享记录仅含脱敏指标。
- 真实未登录 `/admin` 仍显示 Sign in required，未绕过权限。没有提交询问、创建订单或进行付款；本地演示加购已删除并确认购物车为空。

Claude 复核原文（本机忽略输出）：
- A `outputs/claude-design/2026-11-05T07-21-09.807Z.md`
- B `outputs/claude-design/2026-11-05T07-32-40.912Z.md`
- C `outputs/claude-design/2026-11-05T07-41-37.851Z.md`
- D 初审 `outputs/claude-design/2026-11-05T07-28-40.339Z.md`；复审 `outputs/claude-design/2026-11-05T07-48-37.611Z.md`

没有向 Claude 提供真实客户、订单或支付资料。D 复审的按钮对齐/间距低优先级建议未扩大实施范围；真实页面补证后再判断。

## 尚未关闭的门禁

1. **本地可信网络边界**：生产构建在本机缺少托管网络身份，受保护的车型/价格请求不能完整走通。本轮通过现有用例和状态机测试，未改生产保护策略；完整浏览器选车/商业校验不因此标为已完成。
2. **原 B4/B7 发布与支付门禁**：本次没有正式发布、真实支付、托管环境库存/支付验收；原未关闭门禁继续保留。

当前可查看本地新界面；本记录是视觉实施和本地代码验证结果，不是全站功能合规、完整无障碍认证或上线许可。


## 本地登录入口补正

2026-11-05：发现 Next.js 本地生产服务的认证 Request URL 归为 `localhost`，原验收地址 `127.0.0.1` 与浏览器 Origin 不一致，触发认证来源校验。验收入口统一改为 `http://localhost:3141/account`；没有修改来源校验、认证代码、环境密钥或生产设置。

使用空 JSON 的无凭据请求验证：localhost 同源请求进入参数验证（400 AUTH_VALIDATION）；外站 Origin 及显式 cross-site 请求仍为 403 AUTH_UNAVAILABLE。空 JSON 验证没有调用账户登录；另已复用现有会话完成真实登录态页面核对，没有代替用户重新输入密码。记录：`outputs/visual-implementation-20261105/local-auth-origin-check.json`。


## D 登录态补证完成

已复用本机 localhost 的既有管理员会话。Codex 没有输入或保存账户凭据，没有绕过来源或权限校验。

- 会员 Dashboard、Orders、Rewards、Saved Vehicles、Addresses、Account Settings 的桌面 1280 与手机 390 运行态均已核对；无页面横向溢出与错误 alert。导航 aria-pressed 正常，Tab 焦点为 2px solid。
- 地址新增表单可展开（11 个可见字段、4 个必填），取消后返回；没有保存资料。
- 后台 Overview、Orders、Wiper fulfillment、Products、Vehicle fitment、Customers、Enquiries、Emails、Content、Settings，以及库存/订单详情/管理员本人客户详情，均已覆盖桌面和手机只读样本。后台订单表有 8 个列标题，筛选控件原生键盘焦点正常。
- 发现商品变体编辑行在桌面/平板有按钮越界，已将卡片内部改为两列，信息和操作各占整行，去掉重复 SKU；不改编辑字段、Action 或数据逻辑。最新完整门禁通过；重建后在 320/390/768/1024/1280/1440 六种宽度均无页面溢出，所有保存按钮位于可见页面宽度内。
- 超长商品/内容/库存页以代表视口截图采样；没有以失败的超长整页截图作为验收证据。原始私密截图仅保存在忽略目录 private-runtime，不交给 Claude；共享 JSON 仅保留脱敏的布局和状态指标。

最终补证记录：`outputs/visual-implementation-20261105/authenticated-runtime-evidence.json`；最新门禁日志 `batch-d-authenticated-gates.log`。


D 登录态界面验收现已关闭。商品/内容/库存页加载大量历史记录的长度保留，按原方案取代表视口；本轮没有新增分页、改写查询或清理历史数据。库存、客户资料、订单、付款和消息均未执行提交操作。

已保留正常窗口尺寸的 `http://localhost:3141/account`，现有会话仍正常。当前变更未发布。


## 页脚图标与社交链接后续调整

2026-11-05：支付方式改为 Visa、Mastercard、Apple Pay、Google Pay、Afterpay 本地 SVG 图标；移除重复的 We Accept / Follow us 可见辅助标题，保留无障碍名称。社交图标使用现有 Lucide，44px 点击区和键盘焦点，外链新标签页打开并设置 noopener noreferrer。

用户提供的 Facebook（id=61591840591936）与 Instagram（nexautoparts_nz）公开主页均显示 Nexautoparts 并链接 nexautoparts.co.nz；Facebook 还匹配 Auckland 和网站支持邮箱。已通过页脚实际点击验证，Facebook 正常重定向至同一 ID 的 Nexautoparts 主页，Instagram 到指定账号。

Afterpay 使用新西兰官网提供的官方 RGB Bondi Mint 素材，其余四枚图标的来源和版本记录在 public/payment-icons/SOURCES.txt。没有新增依赖、改变支付方式配置或发布。

完整门禁通过：普通测试及两次覆盖率均为 840 通过、0 失败；架构 715 文件、0 错误；类型、lint 和构建通过。320/390/768/1024/1280/1440 宽度均无页面溢出，五个图标全部加载，键盘焦点正常。记录与截图：outputs/footer-icons-20261105/。
