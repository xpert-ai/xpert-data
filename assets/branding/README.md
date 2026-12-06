# OpenXpertData brand assets

[简体中文](README.zh-CN.md) · [Project README](../../README.md)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="wordmark-dark.svg">
  <img src="wordmark-light.svg" alt="OpenXpertData" width="520">
</picture>

The mark extends the [Xpert logo](https://github.com/xpert-ai/xpert/blob/develop/docs/images/logo.svg): the square frame and forward chevron retain the family identity, the open corner represents openness and extensibility, and three ascending bars represent data analysis. The product name is **OpenXpertData**; the repository remains `xpert-data` and npm package names stay unchanged.

## Files

| Use | Editable SVG | PNG |
| --- | --- | --- |
| Icon on light backgrounds | [logo-mark.svg](logo-mark.svg) | [512 × 512](logo-mark-512.png) |
| Icon on dark backgrounds | [logo-mark-dark.svg](logo-mark-dark.svg) | [512 × 512](logo-mark-dark-512.png) |
| Single-color icon | [logo-mark-monochrome.svg](logo-mark-monochrome.svg) | — |
| Wordmark on light backgrounds | [wordmark-light.svg](wordmark-light.svg) | [1300 × 320](wordmark-light.png) |
| Wordmark on dark backgrounds | [wordmark-dark.svg](wordmark-dark.svg) | [1300 × 320](wordmark-dark.png) |
| Favicon with a light background | [favicon.svg](favicon.svg) | [32 px](favicon-32.png), [64 px](favicon-64.png) |
| English README / social cover | — | [readme-en.png](readme-en.png) |
| Simplified Chinese README / social cover | — | [readme-zh-CN.png](readme-zh-CN.png) |
| Brand reference for illustration | [brand-reference.svg](brand-reference.svg) | [brand-reference.png](brand-reference.png) |

## Usage

- Use the matching language cover for each document. Keep the proper name **OpenXpertData** unchanged in every language.
- Use SVG for scalable UI and print placement. Icon and wordmark PNGs have transparent backgrounds; covers are opaque, and favicons include a light rounded background tile.
- Preserve proportions and leave at least one bar-width of clear space around the mark. Use the icon at 24 px or larger; use the favicon exports for browser tabs.
- Use the dark variant on dark backgrounds. Navy is `#132238`, cobalt `#2563EB`, blue `#1689D7`, teal `#08AFA0`, and the dark-background foreground is `#F4F7FC`.
- Keep SVGs as the editable masters. Wordmarks use an Arial/Helvetica/system sans-serif stack; use the supplied PNG when identical raster typography is required.

## Cover generation

The covers are conceptual illustrations, labeled “Illustrative demo” / “产品示意”, rather than product screenshots. They show the relationship between data, ontology, dashboards and Spaces without asserting measured results.

The vector identity was authored as SVG. The covers were created with the built-in **imagegen** tool: [English generation prompt](prompts/readme-en.txt), followed by the [Chinese localization prompt](prompts/readme-zh-CN.txt). The English prompt references [brand-reference.png](brand-reference.png); localization references [readme-en.png](readme-en.png). Keep both language variants aligned when changing the design or copy.

These assets follow the repository's [MIT license](../../LICENSE).
