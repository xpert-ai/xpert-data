# HTML reference index

Use `read_skill_file` relative to the installed live-dashboard SKILL.md.
Use the exact skill-relative paths in the last column. Read the runtime contract,
choose one matching complete example, then load only relevant calculation patterns.
Reuse references already read for this task.

| When to read | Reference | Skill-relative path |
| --- | --- | --- |
| All HTML pages, subscriptions, controls, resize and refresh | [Runtime contract](html-runtime.md) | `references/html-runtime.md` |
| Sankey, weighted flows or metric-switching flow links (桑基图、流向图、流带宽度切换) | [Complete flow example](charts/sankey.md) | `references/charts/sankey.md` |
| Additive decimal or int64 totals, grouped amounts, margins or shares (精确分组、金额、占比、利润率) | [Exact grouping](patterns/decimal-aggregation.md) | `references/patterns/decimal-aggregation.md` |
| No matching chart example, or a basic KPI, chart and table | [Generic lifecycle](html-lifecycle.md) | `references/html-lifecycle.md` |

A chart example already includes the lifecycle. Use the actual provider fields,
units and grain. Compose patterns or write custom code when the request goes
beyond the examples. These are implementation references, never data sources.
