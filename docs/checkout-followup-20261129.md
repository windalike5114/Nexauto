# 待付款提醒调整（2026-11-29）

从订单创建开始计时，待付款满 30 分钟和 1 小时分别提醒一次。`vercel.json` 改为每 5 分钟检查，移除每天运行的旧调度；不再等待结账过期事件。计划检查次数由每天 1440 次降到 288 次，减少 80%；正常发送时间约为第 30–35 分钟和第 60–65 分钟。

- `30m` 阶段在订单年龄 `[30, 60)` 分钟内领取；`1h` 阶段在 `[60, 90)` 分钟内领取。到期后由下一次检查处理。超过窗口不补发，避免旧订单重新触发一天后的提醒。
- 两次提醒至少间隔 25 分钟，以容纳 5 分钟调度误差；第一次因故障明显延迟发送时，第二次相应延后，但仍受 90 分钟截止时间限制。
- 数据库主键和邮件幂等键都包含阶段；两个阶段各最多领取一次。领取后发生付款、发送失败或结果不确定时，不自动重新领取或重发。
- 每次发送前再次查询 Stripe。仅处理真实环境中 open、未付款、无 PaymentIntent 且仍有有效付款链接的结账；跳过已付款、已过期、异步处理中、失败或需人工检查的订单，以及存在较新已付款订单的客户。
- 两封邮件采用温和的保存订单文案，主题含商品名称，正文包含原结账商品、数量、金额和站内返回按钮。商品图片来自 Stripe 已有商品图片；未提供图片时显示文字清单。没有新优惠码或促销段落。
- 删除提醒流程的优惠码创建、查询和 Stripe 优惠接口调用，包括 inspect 模式。无候选订单时仅查询一次数据库即结束，不调用 Stripe。
- 保留退订及跨订单客户冷却规则。同一订单的第一阶段不会被冷却规则误当作另一订单阻止第二阶段。
- 历史发送记录标记为 `legacy`，不重新发送；原退订链接继续抑制同一邮箱或客户的两个阶段。

## 验证与生效

本轮仅修改本地文件，没有修改生产数据库、环境开关、发布或发送邮件。

数据库回归：`node scripts/security/verify-checkout-followup-postgres.mjs`。脚本使用工作区已有 PostgreSQL 二进制，在本机 `127.0.0.1:55439` 创建独立临时集群，验证旧迁移升级、边界、付款与退订抑制、访问权限及并发领取，结束后停止集群。它使用最小依赖表验证提醒 SQL，不代替全站数据库集成验收。结果保存于 `outputs/checkout-followup-20261129/verification.json`。

邮件链接先打开 `https://nexautoparts.co.nz/checkout/return?token=…`。入口将 256 位随机令牌换为仅限 `/checkout/saved` 的 HttpOnly cookie，并立即跳转到不含令牌的站内确认页。数据库只保存令牌的 SHA-256 哈希和原付款页面的到期时间；不在网址里放邮箱、地址或订单编号。生产 cookie 使用 Secure / SameSite=Lax，页面禁止索引并使用 no-referrer。

确认页显示原订单商品、金额、邮箱及收货资料，不依赖原浏览器购物车，也不修改登录身份。收货资料提供 Edit 入口，可页内修改收件人、电话、地址及配送备注；保存期间和编辑未完成时禁止继续付款。客人点击继续付款后，同源 POST 再次核对订单和付款状态，并打开原 Stripe 页面，不创建新订单或付款。POST 绑定已展示的订单编号和收货资料版本，防止其他标签页修改后继续使用旧信息。受保护的数据库查询同时检查邮箱绑定、到期时间和较新已付款订单，阻止继续支付已被替代的旧订单。

收货资料更新通过带版本检查的数据库事务完成，同时写入 `orders.shipping_address`、订单快照及 `checkout_attempts.payment_json`，供发货和结账恢复使用。现有发货流程优先读取网站预先收集的收货资料。此操作不修改 Stripe 已创建付款会话里的账单或 PaymentIntent 数据，不变更商品和运费；当前仅允许 NZ 收货地址。原账单地址会保留为独立账单资料，修改收货地址不会把账单地址一起覆盖。原邮箱仍按专属链接绑定，不在此表单中修改。

模板预览：`node --import tsx scripts/preview-checkout-followup.ts`，生成 `outputs/checkout-followup-preview-20261129/index.html`。可切换两封邮件、手机尺寸及站内确认页；使用示例资料，链接和付款按钮不执行操作。

最新完整代码门禁：`npm run verify`，页内编辑版本输出保存于 `outputs/checkout-followup-20261129/verify-delivery-edit.log`。提醒、返回及页内保存的定向测试为 `node --import tsx --test tests/checkout-followup.test.ts tests/saved-checkout.test.ts tests/saved-delivery.test.ts`。本轮没有执行托管数据库回归或真实邮件测试。

最终结果：页内编辑版本的当前类型、lint、1140 项测试、架构（932 个文件、0 错误）、两层覆盖率和生产构建全部通过，证据见 `outputs/checkout-followup-20261129/verify-delivery-edit.log`。领域层行/分支/函数覆盖率为 96.65% / 93.22% / 97.41%，应用层为 99.15% / 96.00% / 99.66%。本地 SQL / 并发回归、28 项流程定向测试以及模板静态门禁均通过，桌面邮件、手机邮件及可编辑确认页已做浏览器视觉和交互检查。

页内编辑的本地数据库回归还覆盖了事务回滚、过期/已付款拦截及 8 个并发保存仅一个成功。浏览器交互验证使用 `outputs/saved-delivery-ui-app` 内仅含示例资料的隔离 Next.js 测试应用，使用实际组件、客户端校验、接口适配器及保存用例，数据层使用内存仓储；已确认保存接口返回 200、版本递增、刷新后保留修改及原金额。真实 SQL 更新另在本地隔离 PostgreSQL 中验证。记录为 `outputs/checkout-followup-preview-20261129/delivery-ui-verification.json`，不作为托管环境或真实支付验收证据。

上线时依次应用 `20261129094755_checkout_followup_payment_reminders.sql`、`20261129101314_checkout_saved_order_links.sql`、`20261129103421_saved_checkout_delivery_edit.sql`，并发布相应代码及调度配置。迁移删除旧领取函数签名，旧代码不能继续领取发送任务；新代码遇到未升级的数据库会校验失败。保留现有 `CHECKOUT_FOLLOWUP_ENABLED` / `CHECKOUT_FOLLOWUP_SEND_ENABLED` 开关。本次未执行上线操作。
