# OpenXpertData 品牌素材

[English](README.md) · [项目说明](../../README.zh-CN.md)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="wordmark-dark.svg">
  <img src="wordmark-light.svg" alt="OpenXpertData" width="520">
</picture>

图标延续 [Xpert logo](https://github.com/xpert-ai/xpert/blob/develop/docs/images/logo.svg) 的方框与向前箭头，通过开放的右上角表达开放与可扩展，三根递增的数据柱表达数据分析。产品名称统一为 **OpenXpertData**；仓库名仍为 `xpert-data`，npm 包名保持不变。

## 素材清单

| 用途 | 可编辑 SVG | PNG |
| --- | --- | --- |
| 浅色背景图标 | [logo-mark.svg](logo-mark.svg) | [512 × 512](logo-mark-512.png) |
| 深色背景图标 | [logo-mark-dark.svg](logo-mark-dark.svg) | [512 × 512](logo-mark-dark-512.png) |
| 单色图标 | [logo-mark-monochrome.svg](logo-mark-monochrome.svg) | — |
| 浅色背景字标 | [wordmark-light.svg](wordmark-light.svg) | [1300 × 320](wordmark-light.png) |
| 深色背景字标 | [wordmark-dark.svg](wordmark-dark.svg) | [1300 × 320](wordmark-dark.png) |
| 带浅色底的浏览器图标 | [favicon.svg](favicon.svg) | [32 像素](favicon-32.png)、[64 像素](favicon-64.png) |
| 英文 README / 社交分享封面 | — | [英文封面](readme-en.png) |
| 中文 README / 社交分享封面 | — | [中文封面](readme-zh-CN.png) |
| 插画生成用品牌参考 | [brand-reference.svg](brand-reference.svg) | [brand-reference.png](brand-reference.png) |

## 使用方式

- 文档使用对应语言的封面；品牌名称 **OpenXpertData** 在所有语言中保持一致。
- 页面和印刷排版优先使用 SVG。图标、字标 PNG 为透明背景，封面为不透明背景，浏览器图标带浅色圆角底。
- 保持原始比例，图标四周至少留出一根数据柱宽度的空白。独立图标建议不小于 24 像素；浏览器标签页使用专门导出的 favicon。
- 深色背景使用深色版本。品牌色为深蓝 `#132238`、钴蓝 `#2563EB`、蓝色 `#1689D7`、青绿 `#08AFA0`；深色背景上的前景色为 `#F4F7FC`。
- SVG 是可编辑源文件。字标使用 Arial/Helvetica/系统无衬线字体；需要固定文字渲染效果时使用已导出的 PNG。

## 封面生成

封面标注“产品示意 / Illustrative demo”，用于表达数据、本体、看板与协作空间之间的关系，并非产品截图或实测结果。

品牌图形以 SVG 编写，封面使用内置 **imagegen** 工具生成：[英文生成提示词](prompts/readme-en.txt)、[中文本地化提示词](prompts/readme-zh-CN.txt)。英文版本以 [brand-reference.png](brand-reference.png) 为品牌参考，中文版本以[英文封面](readme-en.png)为本地化参考。后续调整构图或文案时同步更新两种语言。

这些素材遵循仓库的 [MIT 协议](../../LICENSE)。
