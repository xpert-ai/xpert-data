const fields = {
  'detail-table': ['category', 'value', 'date'],
  'metric-card': ['label', 'value', 'previous'],
  'metric-group': ['label', 'value', 'previous'],
  'trend-comparison': ['category', 'value'],
  'combo-chart': ['category', 'value', 'secondary'],
  'percent-stacked': ['category', 'series', 'value'],
  'multi-series': ['category', 'series', 'value'],
  waterfall: ['category', 'value'],
  pareto: ['category', 'value'],
  histogram: ['value'],
  'box-plot': ['category', 'value'],
  'small-multiples': ['category', 'series', 'value'],
  treemap: ['group', 'category', 'value'],
  sunburst: ['group', 'category', 'value'],
  sankey: ['source', 'target', 'value'],
  'calendar-heatmap': ['date', 'value'],
  bullet: ['category', 'value', 'target'],
  dumbbell: ['category', 'before', 'after'],
  donut: ['category', 'value'],
  'scatter-bubble': ['category', 'x', 'y', 'size'],
  'matrix-heatmap': ['category', 'series', 'value'],
  funnel: ['category', 'value'],
  radar: ['category', 'series', 'value'],
  'pivot-table': ['group', 'category', 'series', 'value'],
  ranking: ['category', 'value'],
  'target-progress': ['category', 'value', 'target'],
  'event-timeline': ['date', 'label', 'description'],
  'date-range': ['value'],
  'number-range': ['value'],
  'option-filter': ['value'],
  'keyword-filter': ['value'],
  'segmented-filter': ['value'],
  'toggle-filter': ['value'],
  'content-panel': [],
  'tabbed-panel': [],
  'collapsible-panel': [],
  'analysis-note': []
}
const notes = {
  'metric-card':
    'Supply one pre-aggregated row. previous=0 or missing displays no percentage; ratios are not summed.',
  'metric-group':
    'Supply one pre-aggregated row per metric; value and previous must use the same unit.',
  'detail-table':
    'Search, column filters, sort, CSV and pagination operate on returned rows only. Export neutralizes spreadsheet formula prefixes.',
  'percent-stacked':
    'Non-negative values only. Percent denominator uses all returned series, unaffected by legend visibility. A zero total is missing, not 100%.',
  'combo-chart':
    'Primary values are summed by category; secondary is the arithmetic mean per category. Pre-aggregate weighted rates upstream and use one row per category. Axes have distinct labels/units.',
  waterfall:
    'Ordered additive deltas; options.start is the opening balance. Start and Total are generated; do not pass total rows.',
  pareto:
    'Non-negative contributions sorted descending; cumulative denominator includes the entire result. Reference line 80%.',
  histogram:
    'Raw observations, equal width bins, last bin includes the maximum. Missing values are excluded. options.bins=1..40.',
  'box-plot':
    'Raw observations grouped by category. Linear-interpolated quartiles, Tukey 1.5 IQR whiskers and individual outliers.',
  'small-multiples':
    'Facets use the same category order and numeric min/max; values summed by category and series.',
  treemap:
    'Two-level hierarchy group → category; values must be non-negative. Click to drill; breadcrumb restores parent.',
  sunburst:
    'Two-level hierarchy group → category, non-negative values. Click a sector to change root.',
  sankey:
    'Source/target directed acyclic flow; no self-links or negative weights. Highlight adjacency without changing totals.',
  'calendar-heatmap':
    'ISO dates, one row per day. Absent/null cells are missing; zero is a real cell. Range uses the supplied dates.',
  bullet:
    'Actual and target on a common numeric axis. Actual can exceed target; never clamp the displayed value.',
  dumbbell:
    'Paired before/after numeric values on the same axis, including negatives.',
  donut: 'Non-negative composition. Zero total draws no invented shares.',
  'scatter-bubble':
    'Numeric x/y, non-negative size scaled by square root to represent area. Brush and zoom are presentation only.',
  'matrix-heatmap':
    'One row per category × series; missing pairs remain absent, not zero.',
  funnel:
    'Preserve the supplied business stage order. Counts must be non-negative; do not sort by value.',
  radar:
    'Use comparable normalized metrics or an explicitly justified common max. Do not compare incompatible units as if equivalent.',
  'pivot-table':
    'Two row levels group → category, series columns, additive numeric value only. Subtotals and grand total computed before collapsing.',
  ranking:
    'Sort raw numeric values; search and Top N never claim to represent a server-wide ranking.',
  'target-progress':
    'Actual/positive target. Display overachievement above 100%; zero or missing target is unavailable.',
  'event-timeline': 'ISO dates; event descriptions are text, not HTML.',
  'date-range':
    'Emits inclusive ISO-date bounds or null bounds. Resolve query timezone explicitly in the parent. Quick ranges end at options.today or current UTC day.',
  'number-range':
    'Emits inclusive numeric bounds, including zero and negatives; reject reversed ranges.',
  'option-filter':
    'options.choices contains authorized label/value pairs. Emits eq or in; parent maps this to the existing Binding control.',
  'keyword-filter':
    'Enter/Apply emits contains; clear emits clear. Parent uses an authorized parameterized filter; never concatenate SQL.',
  'segmented-filter':
    'Visible single selection with keyboard-operable buttons. options.choices contains label/value pairs.',
  'toggle-filter':
    'Boolean by default; options.onValue/offValue can be explicit primitive business values.',
  'content-panel':
    'Parent passes slots: [{title,element:HTMLElement}]. Move existing mounted nodes rather than rebuild them.',
  'tabbed-panel':
    'Slots retain their DOM, input values and component instances. Arrow keys/Home/End navigate tabs. onResize resizes charts after reveal.',
  'collapsible-panel':
    'Native details/summary preserves child DOM. onResize runs on toggle.',
  'analysis-note':
    'options.text/details are literal text, options.level info/warning/success. Dismiss hides this note only; no data mutation.'
}
const numericRoles = new Set([
  'value',
  'previous',
  'secondary',
  'target',
  'before',
  'after',
  'x',
  'y',
  'size'
])
export function componentSpec(entry) {
  const kind = entry.key.slice(10),
    category = entry.categories[0],
    roles = fields[kind]
  if (!roles) throw Error('Unknown component ' + kind)
  const filter = category === 'filters',
    layout = category === 'layout'
  const roleFields = roles.map((role) => ({
    role,
    label: role,
    logicalType: filter
      ? kind === 'date-range'
        ? 'date'
        : kind === 'number-range'
        ? 'float64'
        : kind === 'toggle-filter'
        ? 'boolean'
        : 'string'
      : role === 'date'
      ? 'date'
      : numericRoles.has(role)
      ? 'float64'
      : 'string',
    required: !['previous', 'description'].includes(role),
    nullable: ['previous', 'value', 'size'].includes(role)
  }))
  return {
    kind,
    category,
    fields: roleFields,
    requiresLibraries: category === 'charts' ? ['echarts'] : [],
    usage:
      notes[kind] ??
      'Render the complete returned result with explicit field mapping.',
    config: {
      kind,
      title: entry.translations['zh-Hans'].title,
      locale: 'zh-Hans',
      fields: Object.fromEntries(roles.map((r) => [r, r])),
      requiredFields:
        filter || layout
          ? []
          : roleFields.filter((f) => f.required).map((f) => f.role),
      options:
        kind === 'metric-card'
          ? { format: 'currency', currency: 'CNY' }
          : kind === 'option-filter' || kind === 'segmented-filter'
          ? { choices: [] }
          : {}
    }
  }
}
