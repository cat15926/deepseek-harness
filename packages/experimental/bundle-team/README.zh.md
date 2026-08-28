# @deepseek-ai/dsh-experimental-bundle-team

[English](README.md) | 中文

可安装的 Agent Teams bundle：一个补丁层，在 `dsh-base` 与 `dsh-web-app` 之上叠加实验性 Team 域、其模型工具、`/team` 命令与 web 控制台。

## 组合

作为 profile 的最后一个 bundle 叠加：

```json
{
  "dsh": {
    "profile": {
      "bundles": [
        "@deepseek-ai/dsh-base",
        "@deepseek-ai/dsh-web-app",
        "@deepseek-ai/dsh-experimental-bundle-team"
      ]
    }
  }
}
```

补丁层以 host 面挂载 `agent-team`、`tool-agent-team`、`command-team`、`team-agents` 与 `client-ui-team`，禁用 `tool-subagent-report`（Team 邮箱拥有对等投递），并默认 `team-lead` agent preset，使每个会话对团队工具名各只有一个定义。`team-agents` 加入预设 Agent 模板命名空间：浏览器里创作的模板物化为用户根 preset，并经 `/team spawn` 拉起为队友。可运行的 profile 见 `examples/web-team/setup-profile.sh`，其中含 web 模块注册表解析控制台 `dsh.client` 行所需的那一个 `node_modules` 链接——`--patch` overlay 无法投递浏览器行。

## Model Experience

### 模型可见内容

不超出成员包：本 bundle 只贡献组合行；工具与指引来自 `tool-agent-team`，命令来自 `command-team`。

### Token 影响

本包自身无影响；见各成员包 README。

### KV 缓存影响

本包自身无影响；组合保持成员包的前缀稳定行为。

## 已知限制与后续工作

- **Workspace-profile 交付** —— 本仓库检出中控制台行经 profile 内软链解析；安装版 dsh 需先发布 bundle 或在 profile 内自行 pnpm install 后该行才可解析。
- **无版本锁定** —— `workspace:*` 成员依赖跟随仓库版本；发布会随 release 锁定。
