# OpenXpertData

[![OpenXpertData：开源 AI 数据分析](https://img.shields.io/badge/OpenXpertData-%E5%BC%80%E6%BA%90_AI_%E6%95%B0%E6%8D%AE%E5%88%86%E6%9E%90-2563EB)](#对标-claude-data-与腾讯灯塔-ai) [![许可证：MIT](https://img.shields.io/badge/%E8%AE%B8%E5%8F%AF%E8%AF%81-MIT-green.svg)](LICENSE)

**Claude Data 与腾讯灯塔 AI 的开源替代，连接数据、业务语义与团队协作。**

[English](README.md) · [快速开始](docs/getting-started.zh-CN.md) · [FAQ](#faq) · [社区交流](#社区交流) · [架构与代码导读](docs/architecture.md) · [开发指南](docs/development.md) · [参与贡献](CONTRIBUTING.md) · [品牌素材](assets/branding/README.zh-CN.md)

在 **Xpert Platform** 上通过 AI 助手创建和持续修改有真实数据支撑的交互式看板。连接已授权的数据、预览真实查询结果、保存工作草稿，人工确认发布后即可筛选、刷新和分享。

## 复制提示词，让 Coding Agent 帮你搭建

将下面这句话复制给 **Codex、Claude Code 等具备终端执行能力的 Coding Agent**：

```text
请按照 https://github.com/xpert-ai/xpert-data/blob/main/docs/getting-started.zh-CN.md 配置 OpenXpertData，优先复用已有 Xpert Platform，安装最新兼容插件并跑通第一个看板示例。
```

已有生产平台、希望手动配置？按[管理员准备](packages/live-dashboard/docs/production-admin.mdx) → [用户手动初始化](packages/live-dashboard/docs/manual-setup.mdx)操作；已有应用看[升级与排障](packages/live-dashboard/docs/upgrade-troubleshooting.mdx)。新建本地体验环境请继续阅读[体验第一个看板](#体验第一个看板)。

![OpenXpertData：连接数据、本体与协作空间的开源 AI 数据分析](assets/branding/readme-zh-CN.png)

本仓库集中维护实时看板、七个数据适配器、UI 组件、示例和文档，拥有独立的开发与发布流程。身份认证、权限、文件、版本存储和执行环境由独立的 Xpert Platform 提供。

## 体验第一个看板

已经运行或配置过 Xpert Platform？[复用现有平台，安装或升级所需插件](docs/getting-started.zh-CN.md#复用现有平台)。

需要新建本地平台时，准备 Node.js 22.14+ 和已启动的 Docker，然后在仓库根目录运行（无需安装源码依赖）：

```sh
node tools/quickstart.mjs start --build-browser
```

打开 **http://localhost:8800**，创建管理员，再按[新手步骤](docs/getting-started.zh-CN.md)检查插件更新、配置模型，在 Explore 初始化实时看板应用。从**探索示例 → 分析与洞察**启动**酒店经营分析**，用随附的 720 条合成预订记录创建 HTML 看板。

[完整新手步骤与排错](docs/getting-started.zh-CN.md)包含工具准备、模型配置、示例卡片的启动方式、筛选与刷新验收。任务自带数据集和 HTML 模板。首次下载需要时间；可显式指定原生 ARM 镜像，本机源码构建沙箱使用 `start --build-sandbox`。

## 可以做什么

- **标准看板**：将统一数据集映射为图表和表格，支持筛选与刷新。
- **HTML 看板**：由 Agent 编写 HTML/CSS/JavaScript，通过已声明的 Binding 请求服务端授权数据。
- **持续修改与版本**：保留同一看板身份和工作草稿，人工发布后形成不可变正式版本。
- **分享**：正式版本链接、账户访问以及受支持数据源的 Token 分享；分享不会授予任意数据访问权限。
- **复用内容**：示例、主题、数据集定义，以及支持 ZIP 导入导出的 Beta 资源库。

“实时”指筛选和刷新时查询当前数据，并不代表默认提供持续推送或自动刷新调度。

## 对标 Claude Data 与腾讯灯塔 AI

OpenXpertData 与 **Claude Data**、**腾讯灯塔 AI** 面向相同的对话式数据分析场景：把业务问题转为可交互看板，并通过对话持续修改。OpenXpertData 面向希望在 Xpert Platform 上自主部署、研究代码和扩展这一流程的团队。

| 维度 | OpenXpertData · Live Dashboard | [Claude Data](https://support.claude.com/en/articles/17454700-get-started-with-claude-data) | [腾讯灯塔 AI](https://beacon.qq.com/) |
| --- | --- | --- | --- |
| 交付与代码维护 | 基于可自托管 Xpert Platform 的 [MIT 开源插件](LICENSE)；应用、Provider 与 UI 代码在本仓库维护 | Claude 付费套餐内的产品功能 | 在线产品；[企业采购](https://beacon.qq.com/pricing)提供商业私有化部署 |
| 数据接入 | CSV/JSON/XLSX、PostgreSQL、MySQL/Doris、REST、MCP、Data Xpert 本体及 Workspace 脚本 | 数据仓库与已连接的应用 | 数据库、数仓、本地文件与在线文档 |
| 创作与修改 | Agent 创作标准或 HTML 看板；预览、工作草稿与显式版本发布 | 对话、直接编辑与版本历史；看板、数据故事和视频 | 对话分析与归因；可编辑图表和看板布局 |
| 查询治理 | 已授权来源发现、查询预览、保存 Binding；平台执行时复核权限 | 可查看图表查询；认证查询（Beta） | 分析过程可追溯，按角色控制访问 |
| 刷新与分享 | 筛选或刷新时查询授权数据；正式版本链接、账户访问与受支持 Provider 的限范围 Token 分享 | 打开且达到刷新条件时更新；使用查看者连接或实时分享授权（Beta） | 在线分享与关键指标监控 |

## 为什么选择基于 Xpert 的 OpenXpertData

- **插件化开发，按业务扩展。** 可以新增[数据适配器](docs/analytics-providers.md)，定制 Agent 工具、Workbench 视图与模板，并独立发布迭代。[架构导读](docs/architecture.md)提供扩展点与源码入口，身份、权限和执行能力由平台统一提供。
- **与 Spaces 一起组织团队工作。** 将实时看板与 [Xpert Spaces 协作空间](https://github.com/xpert-ai/xpert-plugins/blob/main/xpertai/apps/spaces/README.md)组合，把看板、项目文档、文件与其他成果集中组织。[看板内容 Provider 与编辑器](packages/live-dashboard/src/lib/content.provider.ts)通过平台统一内容接口接入，沿用项目成员与权限。
- **让本体系统连接业务语义与分析。** 通过 [Data Xpert 本体适配器](packages/analytics-data-xpert/README.md)发现已发布资源、调用授权的只读 Action，让看板复用业务对象与指标定义。业务语义的建模与发布见[本体工作室](https://docs.xpertai.cn/zh-Hans/data/ontology/ontology-studio)，发布后的对象与图谱探索见[本体空间](https://docs.xpertai.cn/zh-Hans/data/ontology/ontology-workspace)。
- **与 Xpert 应用生态组合。** 将看板工具与其他 [Xpert 应用](https://github.com/xpert-ai/xpert/blob/develop/README_zh.md#官方应用)、[插件](https://github.com/xpert-ai/xpert-plugins)组合到 Assistant 和项目中，让数据查询、分析结果和支撑文档进入同一团队工作流程，并沿用平台的权限边界。

从兼容的 [Xpert 宿主](docs/getting-started.zh-CN.md)开始，按需安装应用与 Provider。宿主要求见[部署指南](docs/deployment.md#compatibility)。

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
corepack pnpm build
corepack pnpm typecheck
corepack pnpm test
corepack pnpm verify
corepack pnpm pack:plugins
```

`test` 构建并执行契约测试；`verify` 检查真实构建入口的插件生命周期、元数据、产物和文档导航；`pack:plugins` 在忽略提交的 `artifacts/` 下生成八个 tarball 和 SHA-256 清单。这些命令无需相邻的平台或插件 checkout。

浏览器测试见[开发指南](docs/development.md)，实际平台安装与验收见[部署指南](docs/deployment.md)。模拟环境和历史记录不能证明当前实例已经部署成功。

## FAQ

**已经有 Xpert Platform，还需要再装一套吗？**

不需要。[复用现有平台](docs/getting-started.zh-CN.md#复用现有平台)，安装或升级到兼容的 Live Dashboard、Files 和 WebTools 发布版，沿用已有模型、沙箱和项目。

**需要模型 API Key 吗？**

AI 创作需要已配置且支持工具调用的模型。可以复用平台中已授权的模型，或配置自己的 Provider 及所需凭据；项目不包含模型调用费用。

**体验前需要业务数据库或 Data Xpert 吗？**

不需要。第一个示例使用随附的 720 条合成预订记录，之后再通过[所需适配器](docs/analytics-providers.md)接入自己的文件、数据库或 Data Xpert 资源。

**必须使用 Codex 等 Coding Agent 吗？**

不必。README 提示词只是安装捷径，也可以按[手动步骤](docs/getting-started.zh-CN.md)操作；配置完成后，在 Xpert 的实时看板助理中创作和修改看板。

**先选标准看板还是 HTML 看板？**

先体验「探索示例」中的酒店经营分析 HTML 模板。HTML 看板支持自定义布局，需要兼容的[浏览器运行时](docs/deployment.md#local-html-browser-runtime)。

**“实时”代表看板一直自动更新吗？**

这里指筛选或刷新时查询当前已授权的数据源，默认不会持续推送数据或自动刷新。

**可以把 Quickstart 环境直接开放到公网吗？**

Quickstart 用于可信的本地体验。公网部署需要配置 HTTPS、访问控制、备份和隔离执行环境，见[部署说明](docs/deployment.md)；漏洞请按[安全政策](SECURITY.md)反馈。

## 社区交流

微信扫描下方二维码，先添加 XpertAI 客服号，再由客服邀请加入社区交流群。

<img src="assets/wechat_xpertai.jpg" alt="XpertAI 微信客服二维码" width="240" />

## 参与发展

欢迎提交 Issue 和 PR，分享使用场景、反馈问题，或改进看板、数据适配器和文档。贡献入口见 [CONTRIBUTING.md](CONTRIBUTING.md)。本仓库 [Issues](https://github.com/xpert-ai/xpert-data/issues) 聚焦看板、Provider、模板和文档；通用平台问题进入 [Xpert Issues](https://github.com/xpert-ai/xpert/issues)。

后续将维护宿主兼容范围，扩展可复现的数据适配示例。来源见[迁移记录](docs/migration.md)，漏洞报告见 [SECURITY.md](SECURITY.md)。

如果 OpenXpertData 对你有帮助，欢迎点个 Star，让更多人发现它。

<a href="https://star-history.com/#xpert-ai/xpert-data&Date">
  <img src="https://api.star-history.com/svg?repos=xpert-ai/xpert-data&type=Date" alt="OpenXpertData Star 增长历史" width="600" />
</a>

## 许可证

Xpert Data 的应用、数据适配器与 UI 采用 [MIT 许可证](LICENSE)。第三方组件与素材保留各自的许可证和版权声明，包括[图标](packages/live-dashboard/skills/live-dashboard/themes/trend-workspace/ICON_LICENSE.txt)和 [Superstore 示例](packages/live-dashboard/skills/live-dashboard/examples/superstore/THIRD_PARTY_LICENSE.txt)。[Xpert Platform](https://github.com/xpert-ai/xpert/blob/develop/LICENSES.md)是独立项目，适用其自身的许可条款。
