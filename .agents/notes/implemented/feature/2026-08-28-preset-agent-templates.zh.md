# Agent Note：settings 接缝之上的预设 Agent 模板

[English](2026-08-28-preset-agent-templates.md) | 中文

状态：已实现

## 问题

团队组建要么由模型驱动（`spawn_teammate` 配临时文本），要么由文件驱动（手编用户根 preset）。用户塑造一个可复用角色——评审人格加清单技能、固定模型、无 shell——没有持久的、可表单编辑的载体；而且队友无法偏离 Lead 的模型路由，因为 `SpawnTeammateRequest` 从不携带子级接缝的 persona、工具过滤或 agent 选项。

创作需要浏览器写路径，但既有的 settings 面刻意不从浏览器编辑组合文本：`agentPreset.copy` 只传 id，其余 preset 写入只有外部编辑器。任何模板创作都必须新增自己的结构化写，而不扩大组合文本的攻击面。

## 决策

模板是一个 `team-agents` settings 命名空间里的记录——`templates: Record<id, TeamAgentTemplate>`，schemastery schema 加 `validate` 钩子（kebab-case id 且排除 `lead`、`allow` 与 `deny` 互斥、persona 与技能文本禁 `{{`、技能名 kebab-case）。settings 接缝供给创作路径所需的一切：schema 校验的 revision 围栏写入、file provider 的持久化、浏览器作用域的 `set(field, value)`——fork 因此不新增任何 RPC 面。

`dsh-experimental-team-agents` 拥有该域：`spawnPlanFrom` 推导完整拉起输入（persona 把每份技能文档折入常驻 persona 段，使技能在压缩下存活；prompt 取模板逐字 spawnPrompt 或固定的确定性引导语）；`rowsForFilter` 把工具名映射到组合行；行定向变换器把每条 `sessionUse` 模板物化进可写 preset 根——persona 行替换、被拒行禁用且 `!!js` 平台表达式收敛为字面 `true`、技能目录经 `customSkillDirs` 接线、外加 `.team-agent.json` 标记。变换只从 loader 方言文本中拼接整行块与编辑行，绝不解析再序列化——`!!js` 函数值无法往返。settings 每次提交重新同步全部模板；外来目录（无标记）警告并跳过；删除绝不移除已物化 preset。

上游 `agent-team` 包新增三个可选 `SpawnTeammateRequest` 字段——`persona`、`toolFilter`、`agentOptions`——在 `spawnAdmitted` 透传给 `startContinuable`，其请求契约本就接受三者并持久化进子级 descriptor 供冷恢复。`command-team` 新增 `/team spawn <template-id> [as <name>]`（仅 Lead、fresh 语境、spawn provider），经 `ctx.settings.get` 读命名空间并派发推导出的计划。

浏览器面在 `client-ui-team`：`settings.section#team-templates` 页（卡片列表、删除二次确认、完整编辑 Modal——工具 chips、技能文档、经 `llm.models` 的模型选择、基础 preset 选择）经绑定的 settings 作用域写入；dock 的添加队友 Modal 派发 `/team spawn`。slug 推导与工具名目录的客户端副本让宿主运行时值留在浏览器包之外（纯度门禁禁止跨插件值导入）；两对副本靠注释互指同步修改。

## 考虑过的替代方案

**模板作为表单创作的 preset 目录。** 否决：浏览器将写组合文本，恰好扩大了既有纯 id `copy` 契约关闭的面。settings 接缝之上的结构化记录让写入保持 schema 校验与 revision 围栏。

**模板库走投影或 mux 通道。** 否决：模板需要创作与 revision 围栏，settings 接缝已经拥有；投影为同一事实增加第二条派生通道。

**在模型可见的 `spawn_teammate` schema 上暴露 model 与 persona。** 推迟：经 `/team` 进入的人工模板保持单一信任边界；模型自选 persona 会在没有确认回路的情况下扩大提示注入面。

**为队友技能目录做子级 preset join。** 推迟：`applyChildComposition` 加入 Lead 的 preset；子级 join 要改稳定包的挂载语义。技能随 persona 段今日即保有压缩保证，`deny: ['skill']` 可整藏技能工具。

**并发模板编辑的全记录合并。** 推迟：客户端作用域按字段围栏写入，一次模板保存在一道 revision 围栏下写整份 `templates` 记录；两个浏览器编辑两个模板是串行而非合并。

## 测试

包级测试钉住 schema 与 validate 拒绝路径、工具行映射及其不适用报告、变换器在真实 standard 组合上的全部分支（persona 拼接、缺失/已有/`!!js` 的禁用行、`customSkillDirs` 插入/追加/去重）、物化器黄金文件集、幂等重生成、free/ours/foreign 碰撞分类、spawn 计划（persona+技能折叠、逐字与缺省 prompt、模型透传）、以及桩服务上的 `/team spawn` 语法臂。真实组合 boot 测试挂载 Loader、file settings provider、preset roster 与本插件：一次 settings 写入物化出 roster 可列出的 preset、一次编辑重生成、外来目录原样保留。上游透传测试钉住三字段到达 `startContinuable` 及缺省时缺席。

## 后果

一次模板保存花费一次 schema 校验的 settings 写加一次有界文件物化；persona 段仅在模板变化时改变，保持物化会话提示的前缀稳定。按模板拉起的队友仅在模板声明时偏离 Lead 的模型路由，其 persona 与工具裁剪经 subagent descriptor 在冷恢复后保持。客户端工具目录与 slug 推导复制了宿主值——注释互指缓解漂移，测试会让其显形。队友技能目录仍加入 Lead 的 preset；persona 携带的技能是常驻文本而非惰性加载，超大技能集在队友每次请求时花费提示 token。
