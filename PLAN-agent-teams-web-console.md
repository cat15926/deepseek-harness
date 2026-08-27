# DSH 多 Agent 协作工具：Agent Teams Web 控制台（实施方案）

> 状态：**已实施完成**（2026-08-27，M1-M4 全部落地）。本文件为评审定稿；实施细节见各包 README 与 Agent Note `2026-08-27-agent-teams-web-console.md`。
> 原则：只新增平行包，不改 `packages/experimental/agent-team`、`tool-agent-team` 源码，保持对上游 deepseek-ai/deepseek-harness 可合并。
>
> 实施产物：
> - `packages/experimental/client-ui-team` — 3 个 Conversation Definition + 卡片渲染器 + TeamDock（含真实日志回放测试，per-file 100% 覆盖）
> - `packages/experimental/command-team` — `/team` 人工命令（9 项测试）
> - `packages/experimental/bundle-team` — 可安装 dsh.bundle（四包叠加层，web 模块注册表验证通过）
> - `examples/web-team/` — `setup-profile.sh`（team profile 一键创建）+ `team-lead` 派生 preset（`apps/cli/config/agent-presets/team-lead/`）
> - Agent Note（双语）+ 三对双语 README + experimental 包表更新；全部文档门禁绿
>
> 运行方式（实施中发现 `--patch` overlay 无法投递浏览器行，最终交付为 bundle + profile）：
> ```sh
> sh examples/web-team/setup-profile.sh && dsh --profile team web
> ```
> 已验证：组合树含全部新行、boot 图含控制台插件、`/plugins/@deepseek-ai/dsh-experimental-client-ui-team/client.js` HTTP 200。

## 背景与目标

DSH 已有实验性 Agent Teams 底座：`packages/experimental/agent-team`（`ctx.agentTeams`：roster、持久邮箱、任务 DAG、CAS、waitForChange）+ `tool-agent-team`（10 个模型工具）。官方声明的最大缺口是 **"No Web controls"**——浏览器中看不到也控制不了团队。

**目标**：补上这个缺口——Web 团队控制台（roster 卡片 + 任务看板 + 邮箱时间线 + 人工控制），服务代码工程场景（Lead 拆任务 → 队友并行改码 → 人工/Lead 终审）。

**关键架构事实**（已验证）：
- Team 事件（`team/member`、`team/task`、`team/message/queued|delivered`）持久化在 **Lead 会话日志**，每事件携带全量快照（TeamMemberSnapshot/TeamTaskSnapshot/TeamMessageSnapshot），经 `events.mux` WebSocket **全量无过滤**推到浏览器 → 客户端插件零后端改动即可渲染
- 队友是 Lead 的 continuable 直接子会话；Web 已有的 `openSubagent`/`subagents.prompt`/`subagents.interrupt` 路由对其直接可用
- 工作区约束门禁强制：依赖 experimental 包的包必须是 `private` + `dsh-experimental-*` 前缀且放 `packages/experimental/`（`packages/experimental/AGENTS.md:6`）→ 新包放 `packages/experimental/` 是仓库规则要求（同目录新增，不动原包）

## 总体方案

新增 **2 个包 + 1 个示例**：

| 新增 | 平面 | 职责 |
|---|---|---|
| `packages/experimental/client-ui-team`（`@deepseek-ai/dsh-experimental-client-ui-team`） | client | 浏览器插件：从 `team/*` 事件组装并渲染控制台 |
| `packages/experimental/command-team`（`@deepseek-ai/dsh-experimental-command-team`） | host | `/team` 人工斜杠命令（原地打断/发消息） |
| `examples/web-team/` | — | `--patch` 组合文件 + keyless 快照测试 |

## 包 A：client-ui-team（client 平面）

**模板**：`packages/client/ui-workflow-run/`（Definition + keyed 渲染器 + assembler 测试全有）。

关键文件：
- `package.json`：private、ESM、exports `.`/`./invariant`/`./client`/`./src/*`；`dsh.client` 注入 `client-runtime`/`ui-conversation`/`locale`；devDep `dsh-experimental-agent-team`（**仅 type-only import**——client 纯度门禁禁止值导入，先例 `packages/client/ui-goal/src/client/index.ts:11-20` 的 `import type {}` 模式）
- `tsconfig.json`：extends `tsconfig.base.client.json`；注册进 **tsconfig.client.json**（唯一聚合）
- `src/client/team-events.ts`：`import type {} from '@deepseek-ai/dsh-experimental-agent-team'` 拉取 SessionEventMap 合并 + 视图数据类型
- `src/client/definitions/{team-member,team-task,team-message}.ts`：三个 ConversationNodeDefinition + ChatNodeDataMap 合并声明
- `src/client/{TeamMemberCard,TeamTaskCard,TeamMessageCard,TeamDock}.tsx` + CSS modules + `locales.ts`（中英）
- `src/invariant.ts`：注明 durable 事件 invariant 由 host 侧 agent-team 包持有，此处无
- `tests/`：assembler 回放 spec（复用 `ui-workflow-run/tests/workflow-run.client.spec.tsx` 的 harness）+ jsdom 卡片/dock spec

**注册**（全部 `ctx.effect`）：`ctx.conversationEvents.register` ×3；`ctx.slots.inject('conversation.chat.node')` ×3（key：`team-member`/`team-task`/`team-message`）；`ctx.slots.inject('conversation.input.dock')` ×1（TeamDock，聚合面板）。`inject = ['conversationEvents','slots','sessions','locale']`。

### 三个 Definition 设计

| | team-member | team-task | team-message |
|---|---|---|---|
| id 提取 | `String(member.id)` | `String(task.id)` | `String(message.id)` / delivered 事件的 `messageId` |
| start 判定 | `phase === 'provisioning'`（首发必为 provisioning，`roster.ts:264`） | `revision === 1`（首发必为 1，`task-board.ts:70`） | `team/message/queued`（必先于 delivered，`mailbox.ts:141`） |
| update | 后续 `team/member` 整快照替换 | 后续 `team/task` 整快照替换 | `team/message/delivered` 置 delivered 标志 |
| State | TeamMemberSnapshot | TeamTaskSnapshot | `{message, delivered}` |

**注意**：不存在"team-start"事件 → 不能做整队单一 Context（assembler 对同一 (kind,id) 二次 start 会抛错，`conversation-assembler.ts:395`）→ **按实体拆 Context** 是唯一合法分解；聚合视图由 TeamDock 从已组装的 `snapshot.chat.nodes` 派生（selector 模式，不扫事件窗口）。

**渲染器**（纯 props 组件）：
- `TeamMemberCard`：名字 + phase 徽章（provisioning/active/failed）、provider · fresh|fork · 描述、失败原因行
- `TeamTaskCard`：主题 + 状态徽章、owner/revision、blocker 与 writeScopes chips；deleted 渲染为划线折叠
- `TeamMessageCard`：`sender → target`、quiet/wakeup 图标、文本预览、queued→delivered 徽章
- `TeamDock`（输入区上方折叠条）：收起 = 成员 phase 计数 + 任务状态计数 + 待投递消息数；展开 = roster（经 `subagentsByParent` 联表实时 running 状态）+ 看板三列（Pending/In progress/Completed）+ 待投递邮箱列表

## 包 B：command-team（host 平面）

**模板**：`packages/goal/command-goal/src/index.ts`。注册 `ctx.commands` 命令 `team`：

```
/team status                 → listMembers + listTasks 文本渲染
/team interrupt <name>       → ctx.agentTeams.interrupt(agent, name)
/team message <name> <text>  → ctx.agentTeams.sendMessage(..., delivery:'wakeup')
```

- 用 `tryMembership(invocation.agent)` 守卫（非 Lead 会话报错）
- 产生持久 `command/run`/`command/done` 事件，走**现有** command 聊天节点渲染，客户端零额外工作
- 依赖 `dsh-commands` + `dsh-experimental-agent-team`；注册进 **tsconfig.host.json**

### 控制路径选择（v1 = 导航 + `/team`，不改 apiproxy）

| 控制 | 路径 | 依据 |
|---|---|---|
| 打开队友转录 | `sessions.openSubagent` | `client/runtime/src/client/contract/sessions.ts:44` |
| 给队友发消息（用户身份） | 导航 + 现有 composer → `subagents.prompt` | `sessions/session.ts:232` |
| 原地打断/发消息 | 卡片按钮 → `session.command('/team …')` | `apiproxy/src/api/sessions.ts:321`（`/` 开头走命令不进模型） |
| 兜底 | 直接对 Lead 说 | sessions.prompt |

## 组合与交付：examples/web-team

`examples/web-team/cordis.yml`（`dsh web --patch` 叠加层，先例 `examples/web-schedule/cordis.yml`）：

```yaml
- insert:
    - id: agent-team
      name: '@deepseek-ai/dsh-experimental-agent-team'
    - id: tool-agent-team
      name: '@deepseek-ai/dsh-experimental-tool-agent-team'
    - id: command-team
      name: '@deepseek-ai/dsh-experimental-command-team'
- id: client-ui-team          # web-app 客户端行注入（照抄 web-schedule 的 client 行写法）
  name: '@deepseek-ai/dsh-experimental-client-ui-team'
```

- web 层已禁用同名 subagent 工具行（`web-app/cordis.patch.yml:388`），`tool-agent-team` 在 `agent/created` 时自行安装 → **无需 headless 配方的冲突禁用**
- 新包名加入 `examples/package.json` deps（`verify-cordis-config` 要求 bare 插件可解析）
- v1 用 `--patch` 即可；`dsh.bundle` 打包留作 M4 可选

## 测试与门禁

| 门禁 | 内容 |
|---|---|
| `pnpm run test` / `test:coverage` | client-ui-team：完整窗口回放、update-only 挂起、prepend 激活 start、live-append == 整体回放、key 稳定性、卡片/dock jsdom、注册+HMR 释放；command-team：语法表、Lead 守卫、interrupt/message/error 分支 |
| `pnpm run test:snapshot` | `examples/web-team/tests/team-console.snapshot.ts`：用现有 keyless 组合（`team.cordis.snapshot.yml` + fixture `team-llm.mjs`，场景扩展 `headless.snapshot.ts:673`）跑真实团队流，再把 Lead 日志经 assembler 回放，inline-snapshot 控制台投影 |
| `DSH_SNAPSHOT=replay pnpm run test:web` | demo 前回归 |
| `pnpm run doc-sync` / `typecheck` / `lint` / `hygiene` | 新包 README（Model Experience + Known Limitations）、`packages/experimental/README.md` 包表行、示例 README |
| Agent Note（必须） | `.agents/notes/implemented/architecture/<date>-agent-teams-web-console.md`：按实体拆 Context 的原因、dock 派生读取、控制路径选型 |

## 里程碑（各自可独立演示）

- **M1 只读卡片**：3 个 Definition + 渲染器 + `examples/web-team` 组合 + 快照。演示：`dsh web --patch examples/web-team/cordis.yml`，让 Lead 建队拆任务，Lead 转录中出现成员/任务/消息卡片，刷新后原样重组
- **M2 Team Dock + 实时状态**：看板/roster 实时联表/待投递计数。演示：队友 claim/complete 时看板列实时变化
- **M3 人工控制**：`/team` 命令 + 卡片按钮（打开/打断/发消息）。演示：Lead 视图内原地打断失控队友、发 wakeup 消息、邮箱卡片翻转为 delivered
- **M4 打磨**：验证队友继承 `code` preset 工具集（`child-agent.ts` applyChildComposition）、README/doc-sync 补全、可选 bundle 化。演示：完整代码工程流——Lead 拆任务、队友并行改码、逐个打开看 diff、看板推进、Lead 汇总

**预期最终结果**：`dsh web --patch examples/web-team/cordis.yml` 打开的浏览器里，实验性 Agent Team 全程可见（roster 卡片、看板 dock、邮箱时间线，刷新/回放安全）且可直接控制（打开/追问/打断队友、以 Lead 身源派发消息），对 `agent-team`/`tool-agent-team` 零源码改动，其余改动均为单行增量注册。

## 风险与对策

1. **installed 部署下 patch 行解析**：profile 启动经 app/bundle 依赖镜像解析行名（`app-boot/src/profile.ts:227`），实验包仅在 examples 声明 → 源码/workspace 运行 OK，安装版 dsh 不行（fork 特性可接受；M4 bundle 化是逃生门）。M1 先 boot-verify
2. **start 判定依赖发射顺序不变**（provisioning 首发/revision=1 首发/queued 先于 delivered）——M1 快照用真实 fixture 日志回放做守卫
3. **历史窗口截断**：update-only Context 挂起直到 `loadOlder()` 补到 start——记入 Known Limitations
4. **client 纯度**：对 agent-team 只能 `import type {}`，值导入会构建失败（`tsdown.client.ts:486`）
5. **web preset 交互**：M1 需 boot-验证 preset 组合的 Lead 真的看到 `spawn_teammate` 工具
6. **合并面**：`tsconfig.{host,client}.json`、`examples/package.json`、`packages/experimental/README.md` 的单行增量——冲突风险低但非零

## 验证方式（端到端）

1. `dsh web --dump-config --patch examples/web-team/cordis.yml` 确认组合树含 4 个新行
2. 起 `dsh web --patch examples/web-team/cordis.yml`（需 `DEEPSEEK_API_KEY`），对话中明确要求"创建 Agent Team 帮我分工实现 X"→ 浏览器验证卡片/dock/控制
3. 刷新页面验证持久重组；`pnpm run test:snapshot` 无 key 回放绿
4. 各门禁命令逐项跑过（见上表）
