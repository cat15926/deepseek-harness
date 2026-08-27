# web-team

[English](README.md) | 中文

Agent Teams 控制台的可运行交付形态：一个 `team` dsh profile，在自带的 base 与 web-app bundle 之上叠加 `dsh-experimental-bundle-team`。overlay 方式无法触达浏览器模块注册表（只有 bundle 层的行进入 `window.__DSH_BOOT__`），因此 bundle 是交付形态。

## 运行

```sh
sh examples/web-team/setup-profile.sh          # creates the team profile (default DSH_HOME)
dsh --profile team web
```

setup 脚本写入 `$DSH_HOME/profiles/team/`：三 bundle 清单与一个 `node_modules` 软链（web 模块注册表经它解析控制台的 `dsh.client` 行）。请 Lead 建队并拆分工作（"创建一个有两个 teammate 的 Agent Team 来分工实现这个功能"），随后在 Lead 的轮次间观察成员、任务与消息卡片；刷新页面后从会话日志原样重组。

## 组合

bundle 补丁层（`packages/experimental/bundle-team/cordis.patch.yml`）以 host 面挂载 Team 域与工具，加入 `/team` 命令与控制台渲染器，禁用 host 面的 report 通道，并默认 `team-lead` preset，让 Lead 与每个队友对团队工具名各只见到一个定义。
