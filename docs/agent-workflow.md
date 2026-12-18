# NexAuto：Codex 与 Claude 设计协作

Codex 是主代理，负责需求、架构、实现、审查、类型、lint、测试、架构检查、覆盖率、构建和验收。
Claude Code 是视觉设计子进程，只输出设计方案或设计评审，由 Codex 决定采纳并统一实施。
不让两个进程同时编辑同一组件；安装协作工具不代表网站已经发布或通过新一轮验收。

## 本机配置

- Claude Code 通过官方 WinGet 包 `Anthropic.ClaudeCode` 安装；`claude auth login` 由用户在官方网页完成。
- 项目 `.codex/config.toml` 连接已有 Vercel MCP，使用 `codex mcp login vercel` 授权。
- 浏览器登录、Vercel CLI 登录和 MCP OAuth 是独立状态。授权后用 `codex mcp list` 检查；当前聊天未加载新工具时重新打开项目聊天。
- MCP 凭据保存到本机认证存储，不放入项目配置。已有 Supabase 等插件连接不复制到 Claude。
- Claude 使用本机登录账户及其可用额度。调用入口不传递环境中的 API 密钥，也不自动切换到 API 计费。

## 发起设计任务

由 Codex 将目标、当前行为、需要保留的交互、相关组件摘要和验收标准写入一份 `.md` 设计简报。
不要附加环境文件、密钥、客户信息、真实订单或支付数据。截图先移除个人信息。
示例简报见 `docs/design-brief.example.md`。

```powershell
Set-Location 'C:\Users\Sanli\Documents\nexauto'
node scripts/agents/claude-design.mjs docs/design-brief.example.md
# 可选：在简报后附加最多三张 PNG/JPEG 截图，每张不超过 5 MiB。
# node scripts/agents/claude-design.mjs outputs/design-brief.md outputs/desktop.png outputs/mobile.png
```

入口从标准输入提交简报、AGENTS.md、架构规范、CLAUDE.md 和显式截图，编码后总输入最多 9 MiB，结果保存到忽略的 `outputs/claude-design/`。
生成结果文件只代表子进程返回了文本；Codex 必须核对内容，确认截图确实被识别，不能把退出成功或文件生成当作视觉验收通过。
它在项目外的临时工作目录运行，禁用工具、MCP、浏览器集成、自动自定义配置与会话持久化，并限制运行时间。
不会自动读取简报中提及的代码路径；需要的组件片段由 Codex 明确整理进简报。
这属于 Claude CLI 的工具限制，不是操作系统级的进程沙箱。

## 交付与验收

1. Claude 提供布局、响应式状态、必要英文界面文案、无障碍要求和验收点。
2. Codex 检查方案符合既有业务与界面规则，按现有分层实现。
3. 完成全部当前门禁，进行桌面与移动端关键流程回归；如需视觉复核，再传入新截图。
4. 正式发布、真实支付及 B4/B7 继续执行已有发布计划与门禁。

## 参考

- [Codex MCP](https://learn.chatgpt.com/docs/extend/mcp?surface=cli)
- [Claude Code 安装](https://code.claude.com/docs/en/setup)
- [Claude Code 子进程调用](https://code.claude.com/docs/en/headless)
