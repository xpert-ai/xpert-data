# 从零运行第一个看板

在制作助理中点击 **打开视图**，默认进入 **探索示例**。视图菜单同时提供 **资产库、模板库、添加数据**（旧版可能显示“我的看板”）。从“资产库”选择已有看板后，草稿会在独立文档标签页中打开。

首次演示使用**探索示例 → 分析与洞察 → 酒店经营分析**（`hotel-operations`）。这个任务自带 HTML 看板模板和 2024 年的 720 条合成酒店预订记录，可以直接演示预订趋势、取消率和房费估算，无需用户上传文件或连接业务数据库。

[English](getting-started.md) · [部署与兼容性](deployment.md) · [开发指南](development.md)

## 在生产平台手动操作

已有平台时无需启动本地环境。管理员先按[生产环境管理员准备](../packages/live-dashboard/docs/production-admin.mdx)安装依赖和准备运行时；组织用户按[用户手动初始化](../packages/live-dashboard/docs/manual-setup.mdx)完成模型、应用、项目和酒店示例。已有应用参见[升级与排障](../packages/live-dashboard/docs/upgrade-troubleshooting.mdx)。以下本地启动命令仅用于独立体验环境。

## 给 Coding Agent 的执行说明

- **先做只读检查。** 阅读适用的 `AGENTS.md`，查找已有的 Xpert Platform 实例，包括已配置但未运行的实例，并核对它们共用的服务和数据。涉及组织或项目的变更，先根据用户指示和当前账号有权查看的信息确定目标。
- **自主完成已授权的工作并验证结果。** 目标和范围明确后，自行决定常规配置、排查可恢复的错误并完成验收，无需逐步请示。保留现有数据和配置。
- **把确需用户决定的问题集中一次问。** 如果检查后仍有只有用户能做的选择，在一条消息中列出当前已知的待决事项，说明选项及影响。例如，草稿有两个合理的保存位置，或需要停掉约定范围之外的服务。等待答复时，继续执行不依赖这些决定的已授权步骤。

1. 按[复用现有平台](#复用现有平台)执行；仅在没有已有平台或明确要求独立环境时[新建平台](#2-启动本地平台)。已有实例不可达或不兼容时先排查，不直接另建。
2. 安装最新兼容的已发布插件并核对实际加载版本，复用可用的账号、模型、沙箱和应用配置，仅补齐缺失项。凭据通过平台界面配置。
3. 从「探索示例」启动「酒店经营分析」，直接发送卡片准备好的请求及其附件。演示请求已包含使用随附数据的授权。打开保存的 HTML 草稿，向用户[演示筛选与刷新](#5-核对已保存结果)，保留未发布状态。
4. 返回平台地址、复用或新建情况、插件版本及实际验收结果；未完成项说明具体阻塞和下一步。

## 复用现有平台

使用已有部署和 Web/API 地址，停止的服务通过原部署方式启动。无需另建平台、编译本仓库或在本机安装 Docker。`quickstart.mjs` 只管理自己的 `openxpertdata-local` 环境。

### 安装或升级所需插件

使用当前默认制作模板运行第一个示例，需要以下三个插件（WebTools 也是模板声明的必需依赖）：

- `@xpert-ai/plugin-live-dashboard`
- `@xpert-ai/plugin-analytics-files`
- `@xpert-ai/plugin-web-tools`

检查已有安装，分别查询各包最新的已发布稳定版本，并验证实际宿主兼容性。各包版本可以不同，仅满足 SDK 版本范围不能证明兼容；记录选定的明确版本，使用较早版本时说明原因。

由 Default 租户的超级管理员通过宿主支持的系统插件流程安装或更新。补齐缺失包、升级旧版本，保留配置，已是目标版本时跳过。按需完成激活或重启并核对实际加载版本，手动操作入口为「设置 → 插件」，可从市场安装或选择「安装插件 → NPM」填写包名与明确版本，详见[管理员准备](../packages/live-dashboard/docs/production-admin.mdx#2-安装基础插件)。

核对宿主用于 HTML 校验的 Linux Browser Runtime 绑定是否健康。在 macOS 上原生运行的 API 需要可用的 Linux 运行时提供方。生产配置见[生产 HTML Browser Runtime](../packages/live-dashboard/docs/production-admin.mdx#5-准备生产-html-browser-runtime)；本地体验另见 [HTML 运行时配置](deployment.md#local-html-browser-runtime)。随后[准备助理](#3-初始化实时看板应用)，复用已有模型、沙箱、应用和项目；需要时更新资源或模板，保留用户定制。其他[数据适配器](analytics-providers.md)按需安装。

## 1. 准备

以下准备仅适用于没有已配置平台，或明确需要单独体验环境的情况。需要 Git、Node.js 22.14+ 和已启动的 Docker Desktop（Linux 可使用 Docker Engine + Compose v2）。镜像、插件首次下载需要联网；AI 创作还需要一个支持工具调用的模型及其 API Key，请在平台页面配置。

本地体验运行 PostgreSQL、Redis、Xpert API、Web 和 NsJail。NsJail 在 Docker 内使用 privileged 模式；仅用于可信电脑上的本地体验。默认 API/Web 发布镜像为 amd64。原生 ARM64 镜像可通过下述变量指定；沙箱必须匹配 Docker 架构，启动器会在启动服务前检查，默认不触发源码构建。完整平台和沙箱镜像较大，首次启动耗时取决于网络和电脑性能，不承诺固定分钟数。

## 2. 启动本地平台

```sh
git clone https://github.com/xpert-ai/xpert-data.git
cd xpert-data
node tools/quickstart.mjs doctor
node tools/quickstart.mjs start --build-browser
```

使用其他已发布镜像时，在首次启动前设置 `XPERT_DATA_API_IMAGE`、`XPERT_DATA_WEB_IMAGE`、`XPERT_DATA_NSJAIL_IMAGE`。原生 ARM64 API/Web 同时设置 `XPERT_DATA_API_PLATFORM=linux/arm64`、`XPERT_DATA_WEB_PLATFORM=linux/arm64`；NsJail 架构自动跟随 Docker。

开发者需要在本机构建沙箱时，显式运行 `node tools/quickstart.mjs start --build-sandbox`。它从固定官方源码构建并复用本地原生镜像，保留现有密钥和数据；首次构建可能较慢。

启动器使用公开镜像和已发布插件。`--build-browser` 会为 Linux API 镜像构建 HTML 校验所需的开发运行时。

Quickstart 启动固定版本，不会自动升级插件。就绪后按相同的[插件更新步骤](#安装或升级所需插件)继续，并同步 `.quickstart/.env` 中对应的 `PLUGINS` 版本项，保留其他配置。

启动器生成随机密钥，保存在 Git 忽略的 `.quickstart/.env` 中；默认 Web 地址为 **http://localhost:8800**，API 为 `http://localhost:8801`。数据库和 Redis 不映射宿主机端口，数据存入独立 Compose 项目 `openxpertdata-local` 的命名卷。再次运行保留配置和数据。

首次启动前可换端口（macOS/Linux）：

```sh
XPERT_DATA_WEB_PORT=8900 XPERT_DATA_API_PORT=8901 node tools/quickstart.mjs start --build-browser
```

PowerShell 可先设置 `$env:XPERT_DATA_WEB_PORT="8900"` 和 `$env:XPERT_DATA_API_PORT="8901"`。已有配置以 `.quickstart/.env` 为准；修改端口时同时修改其中的 `API_BASE_URL`、`CLIENT_BASE_URL`。

看到服务就绪后打开启动器输出的**应用引导链接**（路径 `/explore/apps/live-dashboard?plugin=%40xpert-ai%2Fplugin-live-dashboard&setup=1`）。新版 Xpert 引导会保留该目标，首次创建账号后继续准备应用。只有一个可选组织时自动选择，多个组织时由你选择。若使用较早的平台版本，登录后从侧栏选择组织，再打开同一个链接。

```sh
node tools/quickstart.mjs status  # 查看服务和 API/Web 就绪状态
node tools/quickstart.mjs logs    # 查看最近日志
node tools/quickstart.mjs stop    # 停止，保留数据
node tools/quickstart.mjs start   # 再次启动
```

`start` 还会让 API 写入临时文件，并在沙箱中执行读取，验证服务连接和共享目录；失败时不会宣布启动成功。`status` 证明 API/Web 可访问，模型执行、助理初始化和示例验收需要继续完成下面步骤。生产部署另需域名、TLS、备份和隔离策略，见[部署指南](deployment.md)。

## 3. 初始化实时看板应用

1. 优先复用已授权且支持工具调用的模型，并验证可用。尚未配置时，在应用引导的“连接模型”中添加（旧平台使用模型设置页）。Quickstart 包含 OpenAI Compatible Provider，按需补充其他 Provider；新凭据在平台页面填写。
2. 打开 **Explore / 探索 → 实时看板**，复用已完成的配置；应用尚未安装时选择 **初始化**，设置主模型并完成准备。无需嵌入模型和知识库。
3. 进入 **实时看板助手 / Live Dashboard Assistant**，优先选择已有合适项目，需要时新建“我的第一个看板”。在项目选择器中确定本次演示使用的项目。
4. 确认项目、助理资源和创作沙箱可用。保留宿主已配置的沙箱 Provider，验证工具执行和工作区文件访问。初始化提示缺失资源或能力时，先解决该提示，再发送制作请求。

原生插件加载、应用初始化和助理发布是不同步骤；安装包后仍需核对应用准备状态。现有平台由 Default 租户的超级管理员安装或更新 system 插件，普通用户需要项目创作权限。

## 4. 从探索示例启动酒店经营分析

1. 在制作助理中打开 **打开视图 → 探索示例 → 分析与洞察**，找到**酒店经营分析**（`hotel-operations`），点击**开始此任务**。内置示例首次点击时按需准备固定版本及依赖，无需手动导入 ZIP；随后仍需用户发送。
2. 发送卡片准备的请求，保留预订数据、`reference.html` 和 `authoring-reference.json`。助理读取 live-dashboard 技能，验证数据绑定，参考页面布局，按本次要求编写新的 HTML 看板。
3. 等待草稿保存成功，打开结果卡片。向用户展示页面中的预订指标、月度趋势、渠道结构和预订明细。

## 5. 核对已保存结果

在打开的看板上执行以下操作。汇总指标覆盖全部匹配预订，明细表最多显示前 100 条。

| 操作 | 预期结果 |
| --- | --- |
| 查看全部预订 | 720 条预订，561 条未取消，取消率 22.1% |
| 酒店选择 **City Hotel** | 360 条预订，281 条未取消 |
| 同时将渠道设为 **Direct** | 120 条预订，94 条未取消，未取消预订房费估算为 57,085 欧元 |
| 刷新 | 两个筛选条件保持选中，指标与刷新前一致 |
| 清除两个筛选条件 | 恢复 720 条预订 |
| 关闭后重新打开草稿 | 同一项目中的同一 HTML 看板可打开，仍为未发布草稿 |

保留打开的草稿，向用户报告实际看到的数值。房费按合成数据中未取消预订的每日房价和晚数估算。见[示例数据与模板](../packages/live-dashboard/examples/hotel-operations)。

## 卡住时先看这里

Quickstart 的 `doctor`、`status`、`logs` 命令只用于该体验环境；复用平台时，使用原部署的健康检查和服务日志。

| 现象 | 下一步 |
| --- | --- |
| 找不到 node | 安装 Node.js 22.14+，重开终端 |
| 找不到 Docker / 无法连接 daemon | 启动 Docker Desktop，再运行 doctor |
| 镜像下载慢或失败 | 检查 Docker 网络/代理，重新 start 会复用已下载的层 |
| 端口被占用 | 首次启动设置端口变量；不要停止不相关服务 |
| 启动超时 | 查看 logs，区分下载、插件安装、数据库初始化和实际错误 |
| Explore 没有实时看板 | 检查三个基础插件是否加载成功、宿主是否兼容；健康检查不包含插件业务能力 |
| 没有可选模型 | 完成模型 Provider 配置和验证；无需嵌入模型 |
| 模型反复报工具参数错误 | 确认已读取完整配方；更换能稳定完成多步工具调用的模型。连接成功不等于示例通过 |
| 助理无法读文件或执行工具 | 检查 NsJail 与助理沙箱配置，修复后使用新的对话 |
| 提示 HTML / Browser Runtime 错误 | 保存回执显示 `DASHBOARD_HTML_VALIDATION_UNAVAILABLE` 时，先修复 Browser Runtime 绑定，再复用已准备的任务和数据重试。仅在 Quickstart 体验环境运行 HTML 示例时使用 `node tools/quickstart.mjs start --build-browser`，该选项构建依赖镜像并启用开发运行时；生产环境需隔离运行时。详见[部署说明](deployment.md#local-html-browser-runtime)。 |
| 看不到文件或项目 | 核对当前组织、项目与访问权限，不要通过扩大权限掩盖查询失败 |

反馈问题时附上操作步骤、系统架构、镜像版本和已去除敏感值的错误日志。不要公开 `.quickstart/.env`、模型密钥或用户数据。
