# @deepseek-ai/dsh-experimental-command-team

[English](README.md) | 中文

面向人的 `/team` 斜杠命令，作用于实验性 Agent Teams 域：不离开 Lead 视图即可原地查看与控制本会话的团队。所有变更都经 `ctx.agentTeams` 进行，事件归该包所有。

## 组合

```yaml
- id: command-team
  name: '@deepseek-ai/dsh-experimental-command-team'
```

与 Agent Teams 各包一同组合；`commands` 注册表生效后命令即出现。无需配置。

## 语法

`/team` 或 `/team status` 渲染带实时状态的 roster 与未删除任务看板。`/team interrupt <name>` 取消指定队友的当前轮次（仅 Lead 会话，收件箱保留）。`/team message <name> <text>` 入队一条持久的唤醒型对等消息并回报受理。`/team spawn <template-id> [as <name>]` 从预设 Agent 模板拉起队友（仅 Lead；要求 `team-agents` 插件在组合中）：人格、工具裁剪、捆绑技能与队友独立模型经 `spawnPlanFrom` 从模板记录推导。其余输入回答用法行。不属于任何团队的会话会答复其非成员身份。

命令执行记录普通 `command/run`/`command/done` 会话事件并经既有命令界面渲染；浏览器插件无需配套客户端代码。

## Model Experience

### 模型可见内容

无新增。命令不经模型轮次直接派发；唤醒消息随后按 Team 域普通的已投递对等消息到达目标。

### Token 影响

本包自身无影响；`/team message` 的投递会向目标历史追加发送者框架与消息文本，与任何 Team 对等消息一致。

### KV 缓存影响

对等投递追加在目标可复用历史前缀之后，符合 Team 邮箱契约。

## 已知限制与后续工作

- **无任务变更动词** —— 看板在此只读；任务生命周期仍归模型侧工具或未来扩展。
- **仅 Lead 身源邮件** —— `/team message` 以 Lead 的对等消息（source `team-message`）投递，不是用户身源的 follow-up；用户身份路径是跳转到队友会话。
- **仅文本消息** —— 语法只接受一个文本块；附件与结构化内容不在范围内。
- **拉起仅组 fresh 队友** —— 语法固定 `context: 'fresh'` 与 `provider: 'spawn'`；fork 语境模板保持推迟。
