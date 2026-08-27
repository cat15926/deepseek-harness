# Agent Note：基于按实体 Conversation Node 的 Agent Teams 网页控制台

[English](2026-08-27-agent-teams-web-console.md) | 中文

状态：已实现

## 问题

实验性 Agent Teams 域把完整团队历史持久化在 Lead 会话日志中，但 web 客户端对其不做任何渲染：roster、任务看板与邮箱在原始工具卡片之外不可见，唯一的控制路径是逐个跳转队友会话。[Agent Teams Agent Note](2026-08-05-agent-teams.zh.md) 明确推迟了网页控制。

控制台不能是单一整队 Conversation Context：Team 域没有 `team/started` 类唯一 start 事件，每个 `team/*` 事件只属于一个成员、任务或消息，且 assembler 拒绝对同一 `(kind, id)` 出现第二次 start。原地控制还需要一条不修改 `packages/host/apiproxy` 与 `packages/api/remotes` 的路径，以保持 fork 对上游可合并。

## 决策

控制台由两个新实验包加一个可安装 bundle 构成，对上游 Team 包零源码改动。

`dsh-experimental-client-ui-team` 为每个持久实体族声明一个 Conversation Definition：`team-member` 以 provisioning 快照为 start，`team-task` 以 revision 1 为 start，`team-message` 以 queued 快照为 start，各自以稳定实体 id 为键、全量快照整体替换折叠。三个键控 Chat 渲染器为每个实体呈现一张卡片，`conversation.input.dock` 折叠条从已组装的 Chat 存储派生聚合，而不是扫描事件窗口。成员卡动作经既有 sessions 面导航，并经注入的 `remote.commands` 面派发 `/team interrupt`。

`dsh-experimental-command-team` 在 `ctx.agentTeams` 之上注册 `/team` 人工命令：status 渲染实时 roster 与看板，interrupt 委托给仅 Lead 的打断路径，message 以 Lead 身源入队一条唤醒型对等消息。命令生命周期经既有命令面渲染，客户端无需配套代码。

`team-lead` agent preset（`standard` 的副本，禁用两行旧版子代理控制行）加上 bundle 的 `default: team-lead`，解决了 [headless Team 配方](../../../../examples/headless-agent/team.cordis.snapshot.yml)以禁用行处理的同名工具冲突：web 上旧行位于 preset 面，且 app 级 preset-root 注入会替换配置的 `roots`，因此派生 preset 加 `default` 覆写才是组合正确的修法。

交付形态是 `dsh-experimental-bundle-team`：一个 `dsh.bundle` 补丁层，把四个包叠加在 `dsh-base`/`dsh-web-app` 之上，并作为 `team` profile 的最后一个 bundle 叠层。`--patch` overlay 已被证实不够——web 模块注册表从 bundle 层的行构建 `window.__DSH_BOOT__`，并从 profile 的配置锚解析每个 `dsh.client` 包，overlay 行永远到不了浏览器；profile 携带一个 `node_modules` 软链（`examples/web-team/setup-profile.sh`）供控制台行解析，其余由愈合的内置回退覆盖。

## 考虑过的替代方案

**以 root Session id 为键的单一整队 Context。** 否决：不存在持久 team-start 事件；从首个见到的事件铸造合成 start，会在历史乱序分页载入时破坏 update-only-tail 契约。

**看板走投影单元加 mux 帧。** 推迟：投影适合派生的每会话状态（todos、plan），但控制台需要与轮次交错的内联卡片，这正是 Conversation Node 契约；dock 改读已组装存储，不另开并行通道。

**给 apiproxy 扩展 team 命名空间。** 否决：那要改上游 host 包，破坏 fork 可合并性；组合出的命令注册表上的 `/team` 加既有 sessions remote 已覆盖打开、打断与派发。

**只做 dock 面板。** 否决为唯一界面：内联卡片把每个实体锚定在 Lead 转录的持久位置，重载后靠回放复原；dock 是聚合摘要，不是记录本身。

## 测试

包级测试钉住 Definition 状态机（完整窗口组装、update-only 尾部挂起到 prepend 补齐、live-append 与整体回放等价、防御性 start/update 调用、键稳定性）、每张卡片的全部分支（per-file 100% 覆盖）、dock 派生与实时状态联表、命令语法与权限分支（基于注册表 double）、插件注册与 HMR 释放。一份提交的 fixture——由 headless Team 组合与其确定性 fixture LLM 收割的真实 Lead 日志——在 client 面测试中经三个 Definition 回放，无需子进程即钉住组装出的控制台投影。叠加层经 `dsh web --dump-config --patch` 引导验证，`verify-cordis-config` 覆盖其裸插件名。

## 后果

控制台只渲染已加载历史窗口内的内容；start 事件落在窗口外的实体在 `loadOlder()` 到达前保持挂起，已记为包级限制。消息卡片显示原始目标 Session id，因为持久事件携带的是 id 而非名字；dock 从实时会话列表联表名字。「打断」动作与 `/team` 要求命令包在组合中。Workspace-profile 交付经 profile 内软链解析控制台行；安装版（非 workspace）`dsh` 需先发布 bundle 或在 profile 内自行 pnpm install——发布即 promotion 路径。
