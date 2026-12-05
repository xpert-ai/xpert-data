# Xpert Data · Live Dashboard

[English](README.md) · [快速开始](docs/getting-started.md) · [架构与代码导读](docs/architecture.md) · [开发指南](docs/development.md) · [参与贡献](CONTRIBUTING.md)

在 **Xpert Platform** 上通过 AI 助手创建和持续修改有真实数据支撑的交互式看板。连接已授权的数据、预览真实查询结果、保存工作草稿，人工确认发布后即可筛选、刷新和分享。

![Live Dashboard](packages/live-dashboard/assets/branding/cover-v1.webp)

本仓库集中维护实时看板、七个数据适配器、UI 组件、示例和文档，拥有独立的开发与发布流程。身份认证、权限、文件、版本存储和执行环境由独立的 Xpert Platform 提供。

## 可以做什么

- **标准看板**：将统一数据集映射为图表和表格，支持筛选与刷新。
- **HTML 看板**：由 Agent 编写 HTML/CSS/JavaScript，通过已声明的 Binding 请求服务端授权数据。
- **持续修改与版本**：保留同一看板身份和工作草稿，人工发布后形成不可变正式版本。
- **分享**：正式版本链接、账户访问以及受支持数据源的 Token 分享；分享不会授予任意数据访问权限。
- **复用内容**：示例、主题、数据集定义，以及支持 ZIP 导入导出的 Beta 资源库。

“实时”指筛选和刷新时查询当前数据，并不代表默认提供持续推送或自动刷新调度。

## 体验第一个看板

1. 准备兼容的 [Xpert Platform](https://github.com/xpert-ai/xpert)。
2. 通过平台租户范围的插件安装流程安装 `@xpert-ai/plugin-live-dashboard` 和 `@xpert-ai/plugin-analytics-files`。
3. 初始化 **实时看板助手 / Live Dashboard Assistant**，选择可用模型，并配置创作工具需要的平台沙箱。
4. 从自带的[销售概览示例](packages/live-dashboard/skills/live-dashboard/examples/sales-overview/README.md)开始，保留合成数据标注。
5. 查看草稿、切换筛选并核对结果，确认后发布；修改授权来源文件后刷新，验证数值更新。

前提和预期结果见[快速开始](docs/getting-started.md)。HTML 创作额外需要 Browser Runtime；标准渲染不需要 HTML 浏览器任务。文件示例无需企业数据库或 Data Xpert 服务。

## 代码在哪里

| 目录 | 职责 |
| --- | --- |
| `packages/live-dashboard` | 看板定义、Agent 工具、Workbench、草稿、发布和分享 |
| `packages/analytics-files` | CSV / JSON / XLSX 数据集 |
| `packages/analytics-postgres` | PostgreSQL 只读查询适配 |
| `packages/analytics-mysql` | MySQL 和 Doris 查询适配 |
| `packages/analytics-rest` | 现有 OpenAPI 连接中已批准的操作 |
| `packages/analytics-mcp` | 已批准的只读 MCP 工具结果 |
| `packages/analytics-data-xpert` | Data Xpert 本体数据 |
| `packages/analytics-workspace-script` | 授权 Workspace 中的脚本数据集 |
| `packages/shadcn-ui` | 本仓库独立维护的组件、主题适配和国际化 |
| `packages/dashboard-renderer` | 标准看板浏览器渲染器 |
| `tools` | 生命周期、产物、打包和文档检查 |

八个插件保留原有 npm 包名和持久化标识。Provider 可被其他平台应用复用。数据库驱动仍为独立依赖，按需安装。

八个公开包采用与 ChatKit 相同的联动版本流程：先统一到 **0.9.0**，之后仅发布变更包及受影响的依赖方，参与同次发布的包以组内最高版本为基准统一递增。未变更的包保留原版本。例如 Files 修复发布 `0.9.1`，之后 Live Dashboard 功能升级发布 `0.10.0`，再之后 REST 修复加入 `0.10.1`。详见[发布规则](.changeset/README.md)。

从[架构与代码导读](docs/architecture.md)沿着“Agent → 数据发现和预览 → 保存草稿 → 页面展示 → 发布和刷新”理解实现。浏览器不持有数据库凭据；授权和查询在服务端执行。

## 本地开发

使用 Node.js 22.14+，通过 Corepack 使用仓库固定的 pnpm：

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm test
corepack pnpm verify
corepack pnpm pack:plugins
```

`test` 构建并执行契约测试；`verify` 检查真实构建入口的插件生命周期、元数据、产物和文档导航；`pack:plugins` 在忽略提交的 `artifacts/` 下生成八个 tarball 和 SHA-256 清单。这些命令无需相邻的平台或插件 checkout。

浏览器测试见[开发指南](docs/development.md)，实际平台安装与验收见[部署指南](docs/deployment.md)。模拟环境和历史记录不能证明当前实例已经部署成功。

## 兼容范围与当前限制

- Live Dashboard 固定使用公开 SDK/Contracts **3.40.0** 构建；宿主还必须实现对应运行时能力，安装 SDK 不等于升级服务端。
- Token 分享支持因 Provider 而异；账户分享沿用浏览者的数据权限。
- 资源库与内容包格式处于 Beta。
- **渲染器源码缺口**：原仓库仅提供标准渲染器的压缩产物，没有原始可编辑组件源码和构建工程。本仓库保留原字节并记录来源，不宣称已恢复源码。看板应用、Provider 和 UI 的可编辑代码已包含。详见[渲染器说明](packages/dashboard-renderer/README.md)。

## 参与发展

贡献入口见 [CONTRIBUTING.md](CONTRIBUTING.md)。本仓库 [Issues](https://github.com/xpert-ai/xpert-data/issues) 聚焦看板、Provider、模板和文档；通用平台问题进入 [Xpert Issues](https://github.com/xpert-ai/xpert/issues)。

后续优先事项：恢复 renderer 原始源码和构建工程、维护宿主兼容范围、扩展可复现的数据适配示例。来源见[迁移记录](docs/migration.md)，漏洞报告见 [SECURITY.md](SECURITY.md)。

应用、Provider 和 UI 保留 **AGPL-3.0**；原版 renderer 保留包内 **MIT** 许可证。
