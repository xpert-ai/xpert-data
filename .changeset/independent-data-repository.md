---
"@xpert-ai/plugin-live-dashboard": patch
"@xpert-ai/plugin-analytics-data-xpert": patch
"@xpert-ai/plugin-analytics-files": patch
"@xpert-ai/plugin-analytics-mcp": patch
"@xpert-ai/plugin-analytics-mysql": patch
"@xpert-ai/plugin-analytics-postgres": patch
"@xpert-ai/plugin-analytics-rest": patch
"@xpert-ai/plugin-analytics-workspace-script": patch
---

Move maintenance and source links to xpert-ai/xpert-data. Declare the runtime dependencies required by isolated archive installation; preserve package identities, provider contracts and stored dashboard data.

Use the existing host-bound Integration permission reader for Data Xpert instead of registering a second CQRS module. Keep connector scope checks and post-query revalidation, and fail closed on hosts without the reader.
