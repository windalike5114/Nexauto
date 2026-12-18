# NexAuto 编码要求

修改前必须阅读 [代码架构规范](docs/architecture.md)，以该规范作为实现和验收要求。

- 新功能按 domain 接口 → application 用例 → infrastructure 实现 → interface/页面组织。用例返回 Result，数据连接和具体服务由 `src/infrastructure/di/` 装配。
- 模块只通过公开的 `index.ts` 导出通信。组件通过 props 或经过校验的 API 获取数据；不得直接访问数据库或服务端查询。
- 优先替换旧组件，让调用方使用新接口，再删除旧入口。不要为保持旧组件 API 扩大适配层；确需过渡时记录调用方和删除条件。
- 禁止通过断言、压缩代码行、关闭规则、排除旧目录或增加违规基线来通过检查。函数超过 50 行必须按职责拆分。
- 保留用户已有未提交修改；不顺手改动无关功能，不新增未经确认的依赖。
- 全站界面设计遵循：Avoid unnecessary secondary labels and descriptions. Let the layout do the explaining. 避免不必要的辅助标签和说明，优先用布局与视觉层次表达操作关系；保留必要的状态、错误提示和无障碍信息。
- 提交或宣布完成前，类型、lint、测试、架构、覆盖率、构建必须全部通过。历史验收结果不能替代当前检查，局部合规不能表述成整个项目合规。
- 当前 B4/B7 继续遵守本地验收边界；正式发布和真实支付按执行计划中尚未关闭的门禁处理。

## Codex 与 Claude 协作

- Codex 负责需求分析、架构、实现、代码审查、全部门禁及最终验收。
- 视觉设计可通过 `node scripts/agents/claude-design.mjs <brief.md>` 委派给 Claude Code 子进程；具体流程见 `docs/agent-workflow.md`。
- Claude 默认仅根据显式提供的设计材料输出方案或评审意见，由 Codex 统一修改项目代码；不让两个进程同时修改同一组件。
- 设计材料不得包含环境文件、凭据、客户数据或支付数据。MCP 授权、数据变更及发布仍由 Codex 按原有任务授权和门禁处理。
