# Stripe 订单发票与收据

用户明确要求 Invoice / receipt 在 Stripe 上获取。移除本地 HTML 收据生成及旧入口；不使用历史快照中的 invoice_url 作为文件来源。

## 数据路径

点击操作后单独请求 `/api/account/orders/[id]/documents`。服务端确认账号身份，按订单 ID + 当前 profile 查询归属；兼容未认领的已付款/退款旧邮箱订单。取得服务端保存的 Checkout Session、PaymentIntent 或 invoice ID 后，application 用例调用注入的 Stripe 文档 provider。

- 优先展开 Checkout Session 的 invoice，提供 Stripe hosted_invoice_url 和 invoice_pdf。
- 没有发票时，从 PaymentIntent 展开的 latest_charge 读取 receipt_url，不调用旧 Charges 创建接口。
- 仅有 PaymentIntent 的旧订单可直接读取付款；只有 invoice ID 时要求 invoice 的 order_id 元数据准确关联本订单。
- 校验金额、币种、可用的订单元数据、已知付款标识与原支付邮箱；拒绝不一致结果。仅允许 HTTPS 的 Stripe 官方发票、PDF 和收据域名，不返回支付标识、client_secret 或原始 Stripe 对象。
- 所有 Stripe 调用均为 retrieve/GET；不创建发票、不补扣款、不退款、不触发邮件。不增加项目依赖或更改原付款流程。

## 状态与边界

订单详情、状态和再次购买仍使用原详情接口，不依赖 Stripe 可用性。文件读取失败时显示错误和重试；Stripe 无文件时显示缺失状态，不生成本地替代文件。面板关闭、切换账号或切换操作时取消旧请求，迟到结果不会回填。

Stripe 收据与税务发票区分展示，界面不增加重复说明。用户可直接打开 Stripe 文件；收据链接到期后由 Stripe 自行要求验证，不自动发送邮件。

## 验收

NEX00050 已在本地登录状态下从 Stripe 读出 hosted 发票和 PDF，说明该笔订单仅本地快照缺少链接，不能据此推断 Stripe 没有发票。本轮门禁、边界测试、真实浏览器结果及截图记录在 `outputs/stripe-order-documents-20261106/`。尚未正式发布。
