# @deepseek-ai/dsh-experimental-team-agents

[English](README.md) | 中文

预设 Agent 模板：一个 `team-agents` settings 命名空间，承载人格、工具裁剪、捆绑技能与可选的队友独立模型，并持续同步为用户根 preset。本包拥有域值与推导；Web 创作面在 `dsh-experimental-client-ui-team`，人工拉起命令在 `dsh-experimental-command-team`。

## 组合

```yaml
- id: team-agents
  name: '@deepseek-ai/dsh-experimental-team-agents'
```

与 Agent Teams 各包及一个 settings provider 一同挂载；命名空间在 apply 时注册，无需配置。

## 记录与推导

每条模板记录含 `name`、`description`、`personaPrompt`、可选 `tools`（`allow` 与 `deny` 互斥）、`skills` 文档、可选 `model` 路由（各字段独立回落 Lead 路由）、`basePreset` 派生源（默认 `standard`）、逐字 `spawnPrompt`、`sessionUse`（默认 true）。`validate` 钩子拒绝保留或畸形的 id、并存的工具清单、以及 persona 与技能文本中的 `{{`（persona 段做严格插值）。

`spawnPlanFrom` 推导完整的 `SpawnTeammateRequest` 输入：persona 把每份技能文档折入常驻 persona 段——技能在那里可抵御上下文压缩，首条消息则不能；prompt 取模板逐字 spawnPrompt 或固定的确定性引导语；`tools`/`model` 原样进入队友接缝。

## 物化

每次 settings 提交都把每条 `sessionUse` 模板重新同步进可写 preset 根的 `<id>/`：基础组合经逐行变换（persona 行替换；被拒工具行禁用，`!!js` 平台表达式收敛为字面 `true`；技能目录经 `customSkillDirs` 接线）、`preset.yml` 显示元数据、`skills/` 下的捆绑技能文档、以及 `.team-agent.json` 标记。外来目录（无我方标记）警告并跳过；删除绝不移除已物化 preset——那归 presets 页面所有。

## Model Experience

### 模型可见内容

本包不新增。物化 preset 的 persona 段经普通 preset 接缝到达会话；模板拉起的队友经 `agent-team` 拥有的队友接缝获得其 persona。

### Token 影响

本包自身无。物化会话 preset 把 persona 文本作为常驻段；拉起的队友在同一段携带 persona 与技能文档。

### KV 缓存影响

前缀稳定：persona 段仅在模板变化时改变，且物化在每次同步写出完整组合。

## 已知限制与后续工作

- **队友技能目录加入 Lead 的 preset** —— 捆绑技能随 persona 文本而非子级技能层；`tools.deny: ['skill']` 可整藏技能工具。子级 preset join 需改稳定包，保持推迟。
- **客户端工具目录是镜像清单** —— 浏览器表单的工具名与宿主目录重复；两份清单靠注释互指同步修改。
- **模板写为整记录** —— 客户端 settings 作用域按字段围栏写入；模板保存以一道 revision 围栏写整份 `templates` 记录。
- **物化由 watch 驱动、后写胜出** —— 并发宿主进程写同一 settings 文档依赖 provider 的写锁；没有模板级合并。
