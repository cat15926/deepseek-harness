# @deepseek-ai/dsh-experimental-client-ui-team

[English](README.md) | 中文

dsh web 的持久化 Agent Teams 控制台：成员卡片、任务看板、邮箱时间线与一个聚合 dock，全部在浏览器侧从 Lead 会话的 `team/*` 事件组装。本包只贡献 Conversation Definition 与渲染器；Host 侧的 `agent-team` 包拥有事件与全部变更路径。

## 组合

```yaml
- id: client-ui-team
  name: '@deepseek-ai/dsh-experimental-client-ui-team'
```

与 `dsh-experimental-agent-team`、`dsh-experimental-tool-agent-team` 一同组合（见 `examples/web-team/cordis.yml`）。插件无需配置。

## Definition 与界面

三个 Conversation Definition 按稳定实体身份折叠持久 Team 事件族：`team-member` 以成员 Session id 为键、以 provisioning 快照为 start；`team-task` 以 Team 内任务 id 为键、以 revision 1 为 start；`team-message` 以消息 id 为键、以 queued 快照为 start、以 delivered 回执为 update。全量快照事件让每次折叠都是按 id 整体替换。

键控 Chat 渲染器为每个实体呈现一张卡片：成员卡含 phase、provider、context 与失败原因；任务卡含状态、负责人、版本、阻塞项与写入范围；消息卡含发送者、目标、投递模式、文本与投递状态。成员卡还带「打开」（跳转到队友会话）与「打断」（经组合的命令包派发 `/team interrupt <name>`）动作。

`conversation.input.dock` 折叠条聚合所有已组装节点：收起时显示成员按 phase、任务按状态、待投递邮件的计数；展开时显示经会话列表联表的实时 roster、按状态的看板摘要与待投递列表。首个 Team 节点出现前不渲染任何内容。

## Model Experience

### 模型可见内容

无。所有界面都是浏览器侧对持久事件的渲染，事件归 Host 包所有；本包不新增 prompt 区、工具或会话事件。

### Token 影响

无。

### KV 缓存影响

无。

## 已知限制与后续工作

- **无整队聚合 Context** —— 不存在 `team/started` 类持久事件，按实体拆 Context 是 assembler 唯一合法分解；dock 的聚合从已组装的 Chat 存储派生。
- **历史窗口截断** —— 仅含 update 的尾部会挂起，直到 `loadOlder()` 补齐该实体的 start 事件；start 落在已加载窗口之外的实体不渲染。
- **消息卡不做队友名联表** —— `team/message/*` 事件携带的是目标 Session id 而非名字；dock 经会话列表联表实时行，内联卡片显示原始 id。
- **动作依赖命令包** —— 「打断」动作派发 `/team interrupt`；需组合 `dsh-experimental-command-team`，否则该行返回"未知命令"。
