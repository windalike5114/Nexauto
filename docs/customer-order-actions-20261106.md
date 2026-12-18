# 账户订单操作恢复

四个订单操作在旧版和优化后代码里都只有 disabled 按钮，没有处理器。本次用 OrderActions 替换旧占位入口。

- View Details：按需读取当前账号的订单明细、历史单价/行金额、订单总额和交付地址。
- Track Order：显示订单当前支付和准备状态。现有数据模型没有承运商或物流单号字段，明确显示尚未记录追踪信息，不把卡口准备状态当作快递已送达。
- Invoice / receipt：按用户后续要求改为从 Stripe 实时读取已有关联发票、发票 PDF 或付款收据。旧本地 HTML 收据生成入口已经删除；不创建或补开发票。实现与本轮验收见 `docs/stripe-order-documents-20261106.md`。
- Reorder：列出历史商品及数量，选择当前商品/选项后通过既有购买流程加购。不会复制旧价格、旧适配结果或直接提交付款；没有可售商品时仍可回到商店搜索。

实现依照 domain/account-orders → application/account-orders → infrastructure/account-orders → interface/account-orders/API/组件分层；只在 DI 连接数据库。接口沿用服务端确认的账号身份，查询同时约束订单 ID 和 owner；旧邮箱订单只允许未归属且已付款/退款、邮箱与当前已验证账号一致。接口返回私有 no-store 响应，不返回 Stripe 支付凭据、内部备注或原始快照。

组件只接受经过 schema 校验的接口结果。切换操作或关闭面板会取消旧请求；关闭后、切换账号或卸载后的迟到响应不再更新面板。关闭操作恢复键盘焦点。再购买不修改当前车型和购物车。

本次无数据库迁移、生产订单写入、退款、付款或邮件操作。完整检查和浏览器证据写入 outputs/customer-order-actions-20261106/。真实登录订单验收需要用户自行在本地账户页登录。
