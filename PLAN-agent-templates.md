# DSH 预设 Agent 模板系统（Preset Agent Templates）实施方案

> 状态：**已实施完成**（2026-08-28，M1-M4 全部落地）。实施细节见各包 README 与 Agent Note `2026-08-28-preset-agent-templates.md`。
>
> 实施产物（累计 154 项测试，全门禁绿）：
> - `packages/experimental/team-agents` — settings 命名空间 + validate + 工具行映射 + 行定向变换器 + 物化器 + spawnPlan + boot 测试
> - `packages/experimental/agent-team` — SpawnTeammateRequest 三可选字段透传（获准上游改动）
> - `packages/experimental/command-team` — `/team spawn <id> [as <name>]` 语法臂
> - `packages/experimental/client-ui-team` — settings.section 表单 + TeamSpawnModal + Dock 集成
> - `packages/experimental/bundle-team` — 新增 team-agents 行
> - 双语 README×4 对 + Agent Note（双语）+ experimental 包表；全部文档门禁绿
>
> 端到端已验证（M4 live boot）：`settings.mutate` RPC 写模板 → 命名空间注册（13 namespaces 含 team-agents）→ 用户根 preset 物化（persona 行改写 + 5 行禁用 + customSkillDirs 接线 + skills 落盘 + marker）。

## 背景与目标

用户通过 **Web 表单**创作 Agent 模板（人格 persona + 技能 = toolFilter 硬能力 + 捆绑技能文档 + 可选独立模型），模板双用途：
1. **团队模式**：控制台 UI / `/team` 命令按模板拉起队友（含差异化模型——解决上一轮确认的"队友强制继承 Lead 模型"限制）
2. **普通会话**：物化为用户根 preset，新会话以模板开局（复用现有 hero-chip 选择流）

沿袭 feature #1 原则：平行包为主；上游 `packages/experimental/agent-team` 仅一处已获准扩展（~15 行）；**apiproxy 零改动**。

## 核心架构决策

| # | 决策 | 要点 |
|---|---|---|
| D1 | 模板存 **settings namespace `team-agents`** | `{templates: Record<id, TeamAgentTemplate>}`；schema 校验 + `mutate` 路径写 + `expectedRevision` 并发控制；持久化由 file provider 承担。**零新增 RPC** |
| D2 | 创作 UI = 扩展 client-ui-team，新增 `settings.section#team-templates` 卡片 + 表单 Modal | 模型下拉取 `api.llm.models`（会话无关目录）；工具 chips 取 team-agents 的映射目录 |
| D3 | 会话用途 = **watch 驱动自动物化**为用户根 preset | `$DSH_HOME/.agent-presets/<模板id>/`（persona 行改写 + 工具行禁用 + skills/ 落盘）；保存即发布、编辑即重生成；foreign 目录拒绝；删除不删产物 |
| D4 | 团队拉起 = `/team spawn <id> [as <name>]` + 控制台"添加队友"Modal | **persona = 人格+技能全文**（system-prompt 段、抗压缩），prompt = 任务引导；toolFilter/agentOptions 原样透传 |
| D5 | 队友技能分化 v1 = toolFilter（可 `deny:['skill']`）+ 技能内联 persona | per-child preset join 需改稳定包 `subagent/child-agent.ts`，延后（Known Limitation） |
| D6 | 上游唯一改动 = `SpawnTeammateRequest` 增可选 `persona/toolFilter/agentOptions` + roster 透传 | `ContinuableStartSpec.request` 本就接受三者并持久化进 descriptor 冷恢复重放——接缝天然存在 |
| D7 | 物化器 = **行定向文本变换**（绝不 YAML load+dump） | standard 组合含 `disabled: !!js` 平台行，函数值不可序列化；变换只认声明支持的行形状 |

## 包布局

| 包 | 动作 |
|---|---|
| `packages/experimental/team-agents`（**新**，host） | namespace+schema+validate、工具名↔组合行映射、行定向变换器、物化器、spawnPlan 纯函数、slug |
| `packages/experimental/agent-team`（上游，sanctioned） | types.ts 三可选字段 + `roster.ts:280-289` spawnAdmitted 透传 + 透传测试 |
| `packages/experimental/command-team`（改） | `/team spawn` 语法臂：读 settings → spawnPlanFrom → spawnTeammate |
| `packages/experimental/client-ui-team`（改） | `TemplateLibraryController` + TeamTemplatesSection + TeamTemplateEditor + TeamSpawnModal + locales |
| `packages/experimental/bundle-team`（改） | patch 层插 `team-agents` 行 + deps |

## 关键接口草图

**TeamAgentTemplate**（`team-agents/src/types.ts`）：
```ts
{ name, description, personaPrompt,           // 必填；personaPrompt 禁 '{{'
  tools?: {allow?: string[], deny?: string[]},  // 互斥
  skills?: [{name: slug, content}],
  model?: {provider?, model?},                 // 各字段独立回落 Lead 路由
  basePreset?: string,                         // 物化派生源，默认 standard
  spawnPrompt?: string,                        // 缺省自动引导语（入快照钉死）
  sessionUse?: boolean, publishedPresetId?: string }
```

**SpawnTeammateRequest 扩展**（agent-team/src/types.ts + roster.ts）：
```ts
request: { prompt, parent,
  ...persona !== undefined ? {persona} : {},
  ...toolFilter !== undefined ? {toolFilter} : {},
  ...agentOptions !== undefined ? {agentOptions} : {} }
```

**`/team` 语法**：`/team spawn <template-id> [as <name>]`（仅 Lead；USAGE 同步更新）。

**物化产物**（以 `code-reviewer`、deny bash/web_search 为例）：
```
~/.dsh/agent-presets/code-reviewer/
├── agent.cordis.yml   # standard 派生：persona 行重写、tool-bash/pwsh+tool-web 行 disabled:true（!!js 平台行替换为字面量）、skill-filesystem 加 customSkillDirs 字面路径
├── preset.yml         # name/description
└── skills/<name>/SKILL.md
```

## 已验证的承重事实

- settings RPC `describe/update/mutate/replace`（schema 校验+revision）；`settingsNamespace()` 注册（shell 先例）；records-map schema 先例 `permission-presets/src/index.ts:178 z.dict`
- `llm.models` 会话无关模型目录（apiproxy/src/api/llm.ts:49）——表单模型下拉数据源
- `ContinuableStartSpec.request` 接受 persona/toolFilter/agentOptions；spawn/fork provider 全 capability；持久化 descriptor + 冷恢复重放（continuation.ts:409-476）
- `spawnAdmitted` 现只透传 {prompt,parent,provider}（roster.ts:280-289）——唯一断点
- 队友名规则 `MEMBER_NAME`（roster.ts:24,451：kebab ≤64 ≠lead）
- settings.section 槽：list/root scope，id/order/label（ui-agent-preset AgentPresetSection 先例）
- 用户根 preset 可携带 skills/（cordis preset 先例）；discovery 每次重读（无需重启）
- standard 组合 `disabled: !!js` 平台行（行定向变换的原因）
- 我方资产：command-team（ctx.agentTeams）、client-ui-team（TeamDock+runCommand 面）、bundle-team、headless team 快照场景

## 测试映射

| 门禁 | 内容 |
|---|---|
| per-file 100% | schema/validate 全拒绝路径；slug；工具行映射+unapplicable；变换全分支（含 !!js 跳过）；物化黄金断言+幂等+free/ours/foreign；spawnPlan；插件注册/HMR；/team spawn 语法表（桩）；agent-team 透传断言；UI 卡片/表单/Modal/冲突恢复 |
| REAL-composition | team-agents boot 测试：Loader 启动 → settings.update 写模板 → 断言用户根物化 + agentPresets.list 可见 → /team spawn 全链路 |
| keyless 快照 | headless team 场景扩展：预置模板 settings + 注入 `/team spawn` 人命令，断言 persona 段/toolFilter 投影 |
| doc-sync | 3+1 对双语 README、Agent Note（双语）、experimental 包表、translation pairing |
| verify-cordis-config / 双 tsc 聚合 / oxlint / hygiene | 常规 |

## 里程碑

- **M1 数据层**：agent-team 透传扩展 + team-agents 包（schema/映射/spawnPlan）+ bundle 行 → 手编 settings 文件即可 `/team spawn` 拉起带人格+工具裁剪+独立模型的队友
- **M2 物化桥**：transform + materialize + watch sync + boot 测试 → 改模板即同步 preset，新会话可选开局
- **M3 创作+控制台 UI**：settings 全表单 + TeamSpawnModal → 浏览器全程闭环（建模板→保存→按模板拉人）
- **M4 门禁收口**：快照扩展、e2e 冒烟、双语文档、全门禁绿

## 风险与对策

1. **组合文本变换脆弱** → 只认声明行形状、黄金测试钉死、坏产物不落盘（临时文件校验后覆盖）
2. **上游合并冲突** → 改动收敛 types 接口尾 + roster 单点 spread
3. **persona 严格插值撞 `{{`** → 创作端校验拒绝
4. **revision 冲突** → mutate 路径写缩小冲突面；SettingsConflictError → 提示+重读
5. **技能全文 token 成本** → 表单字符数提示 + `deny:['skill']` 硬关 + Known Limitation 记录 per-child preset 方向

## 验证方式（端到端）

1. `dsh --profile team web` → 设置 → Agent 模板 → 表单建「代码评审员」（deny bash、绑技能、选独立模型）→ 保存
2. 卡片显示"已同步为预设 code-reviewer"；新会话 hero chip 可选其开局，会话内无 bash 工具
3. 控制台 TeamDock「＋添加队友」→ 选模板 → roster 出现新成员卡；`/team status` 可见；成员转录含人格段、bash 调用被拒、模型为模板指定
4. 全门禁逐项跑过（见测试映射）
