import { words, format } from './ui.mjs'
import {
  numeric,
  sum,
  unique,
  grouped,
  distribution,
  histogram,
  waterfall,
  percentMatrix,
  validateFlow
} from './model.mjs'
export function chartOption(kind, rows, config, colors) {
  const t = words[config.locale] ?? words['zh-Hans'],
    f = config.fields ?? {},
    o = config.options ?? {},
    field = (role) => f[role] ?? role,
    label = (role) => o.labels?.[role] ?? field(role)
  const number = (r, k) => numeric(r[field(k)]),
    names = unique(rows.map((r) => r[field('category')])),
    values = rows.map((r) => number(r, 'value'))
  const seriesNames = unique(rows.map((r) => r[field('series')])),
    seriesData = (s) =>
      names.map((c) =>
        sum(
          rows
            .filter(
              (r) =>
                String(r[field('category')] ?? '') === c &&
                String(r[field('series')] ?? '') === s
            )
            .map((r) => r[field('value')])
        )
      )
  const option = {
    animation: false,
    color: colors,
    textStyle: { color: o.textColor ?? '#475569', fontFamily: o.fontFamily },
    tooltip: { trigger: 'axis', renderMode: 'richText', confine: true },
    legend: {
      type: 'scroll',
      bottom: 0,
      textStyle: { color: o.textColor ?? '#475569', fontFamily: o.fontFamily }
    },
    grid: { left: 58, right: 32, top: 30, bottom: 66, containLabel: true },
    xAxis: { type: 'category', data: names, axisLabel: { hideOverlap: true } },
    yAxis: { type: 'value', splitLine: { lineStyle: { color: '#94a3b833' } } },
    series: []
  }
  const data = grouped(rows, field('category'), field('value'))
  switch (kind) {
    case 'trend-comparison':
      option.xAxis.data = data.map((r) => r.name)
      option.series = [
        {
          name: label('value'),
          type: o.chartType === 'bar' ? 'bar' : 'line',
          data: data.map((r) => r.value),
          smooth: false,
          showSymbol: true
        }
      ]
      break
    case 'combo-chart':
      option.yAxis = [
        { ...option.yAxis, name: label('value') },
        { type: 'value', name: label('secondary'), splitLine: { show: false } }
      ]
      option.series = [
        {
          name: label('value'),
          type: 'bar',
          data: names.map((c) =>
            sum(
              rows
                .filter((r) => String(r[field('category')]) === c)
                .map((r) => r[field('value')])
            )
          )
        },
        {
          name: label('secondary'),
          type: 'line',
          yAxisIndex: 1,
          data: names.map((c) => {
            const v = rows
              .filter((r) => String(r[field('category')]) === c)
              .map((r) => number(r, 'secondary'))
              .filter((v) => v !== null)
            return v.length ? sum(v) / v.length : null
          })
        }
      ]
      break
    case 'percent-stacked': {
      const m = percentMatrix(
        rows,
        field('category'),
        field('series'),
        field('value')
      )
      option.xAxis.data = m.categories
      option.tooltip.formatter = (items) =>
        items
          .map(
            (item) =>
              `${item.seriesName}: ${format(item.data.raw, o)} (${format(
                item.value / 100,
                { format: 'percent' }
              )})`
          )
          .join('\n')
      option.yAxis = {
        ...option.yAxis,
        max: 100,
        axisLabel: { formatter: '{value}%' }
      }
      option.series = m.names.map((n, i) => ({
        name: n,
        type: 'bar',
        stack: 'total',
        data: m.values[i].map((v, j) => ({ value: v, raw: m.raw[i][j] }))
      }))
      break
    }
    case 'multi-series':
      option.dataZoom = [
        { type: 'inside' },
        { type: 'slider', bottom: 25, height: 15 }
      ]
      option.grid.bottom = 90
      option.series = seriesNames.map((n) => ({
        name: n,
        type: o.chartType === 'line' ? 'line' : 'bar',
        stack: o.stacked ? 'total' : undefined,
        data: seriesData(n)
      }))
      break
    case 'waterfall': {
      const points = waterfall(data, Number(o.start) || 0)
      option.xAxis.data = points.map((p) =>
        p.name === 'Start' ? t.start : p.name === 'Total' ? t.total : p.name
      )
      option.series = [
        {
          type: 'custom',
          name: label('value'),
          encode: { x: 0, y: [1, 2] },
          data: points.map((p, i) => [
            i,
            p.from,
            p.to,
            p.total ? 0 : p.to >= p.from ? 1 : -1
          ]),
          renderItem: (params, api) => {
            const a = api.coord([api.value(0), api.value(1)]),
              b = api.coord([api.value(0), api.value(2)]),
              w = api.size([1, 0])[0] * 0.55
            return {
              type: 'rect',
              shape: {
                x: a[0] - w / 2,
                y: Math.min(a[1], b[1]),
                width: w,
                height: Math.max(1, Math.abs(a[1] - b[1]))
              },
              style: { fill: api.value(3) < 0 ? colors[3] : colors[0] }
            }
          }
        }
      ]
      break
    }
    case 'pareto': {
      if (data.some((r) => r.value < 0))
        throw Error('Pareto requires non-negative contributions')
      data.sort((a, b) => b.value - a.value)
      const total = sum(data.map((r) => r.value))
      let accum = 0
      option.xAxis.data = data.map((r) => r.name)
      option.yAxis = [
        option.yAxis,
        {
          type: 'value',
          min: 0,
          max: 100,
          axisLabel: { formatter: '{value}%' }
        }
      ]
      option.series = [
        { name: label('value'), type: 'bar', data: data.map((r) => r.value) },
        {
          name: t.cumulative,
          type: 'line',
          yAxisIndex: 1,
          data: data.map((r) =>
            total ? ((accum += r.value) / total) * 100 : null
          ),
          markLine: {
            symbol: 'none',
            data: [{ yAxis: 80 }],
            lineStyle: { type: 'dashed' }
          }
        }
      ]
      break
    }
    case 'histogram': {
      const bins = histogram(values, o.bins)
      option.xAxis.data = bins.map(
        (b, i) =>
          `${b.min.toFixed(1)}–${b.max.toFixed(1)}${
            i === bins.length - 1 ? ' inclusive' : ''
          }`
      )
      option.series = [
        {
          name: t.count,
          type: 'bar',
          barCategoryGap: '3%',
          data: bins.map((b) => b.count)
        }
      ]
      break
    }
    case 'box-plot': {
      const stats = names.map((n) =>
        distribution(
          rows
            .filter((r) => String(r[field('category')]) === n)
            .map((r) => r[field('value')])
        )
      )
      option.series = [
        { name: t.quartiles, type: 'boxplot', data: stats.map((s) => s.box) },
        {
          name: t.outliers,
          type: 'scatter',
          data: stats.flatMap((s, i) => s.outliers.map((v) => [i, v]))
        }
      ]
      break
    }
    case 'small-multiples': {
      const groups = unique(rows.map((r) => r[field('series')]))
      const shared = groups
          .flatMap((name) => seriesData(name))
          .filter((v) => v !== null),
        min = Math.min(0, ...shared),
        max = Math.max(1, ...shared)
      option.legend = { show: false }
      option.title = []
      option.grid = []
      option.xAxis = []
      option.yAxis = []
      option.series = []
      groups.forEach((name, i) => {
        const top =
            12 +
            Math.floor(i / 2) * Math.min(42, 80 / Math.ceil(groups.length / 2)),
          left = i % 2 ? 57 : 10
        option.title.push({
          text: name,
          left: `${left}%`,
          top: `${top - 9}%`,
          textStyle: { fontSize: 12, color: o.textColor ?? '#475569' }
        })
        option.grid.push({
          left: `${left}%`,
          top: `${top}%`,
          width: '35%',
          height: `${Math.min(30, 60 / Math.ceil(groups.length / 2))}%`
        })
        option.xAxis.push({
          type: 'category',
          data: names,
          gridIndex: i,
          axisLabel: { hideOverlap: true }
        })
        option.yAxis.push({ type: 'value', min, max, gridIndex: i })
        option.series.push({
          type: 'line',
          name,
          xAxisIndex: i,
          yAxisIndex: i,
          data: seriesData(name)
        })
      })
      break
    }
    case 'treemap':
    case 'sunburst': {
      if (values.some((v) => v !== null && v < 0))
        throw Error('Hierarchy requires non-negative values')
      const groups = unique(rows.map((r) => r[field('group')]))
      const tree = groups.map((name) => ({
        name,
        children: grouped(
          rows.filter((r) => String(r[field('group')] ?? '') === name),
          field('category'),
          field('value')
        )
      }))
      delete option.xAxis
      delete option.yAxis
      option.tooltip.trigger = 'item'
      option.series = [
        {
          type: kind,
          data: tree,
          ...(kind === 'treemap'
            ? {
                roam: false,
                nodeClick: 'zoomToNode',
                breadcrumb: { show: true },
                label: { show: true }
              }
            : {
                radius: ['15%', '90%'],
                nodeClick: 'rootToNode',
                label: { rotate: 'radial' }
              })
        }
      ]
      break
    }
    case 'sankey': {
      const links = rows.map((r) => ({
        source: String(r[field('source')]),
        target: String(r[field('target')]),
        value: number(r, 'value')
      }))
      validateFlow(links)
      delete option.xAxis
      delete option.yAxis
      option.tooltip.trigger = 'item'
      option.series = [
        {
          type: 'sankey',
          data: unique(links.flatMap((r) => [r.source, r.target])).map(
            (name) => ({ name })
          ),
          links,
          emphasis: { focus: 'adjacency' },
          lineStyle: { color: 'source', curveness: 0.45 }
        }
      ]
      break
    }
    case 'calendar-heatmap': {
      const dates = unique(rows.map((r) => r[field('date')])).sort()
      if (
        dates.some(
          (d) =>
            !/^\d{4}-\d{2}-\d{2}$/.test(d) || !Number.isFinite(Date.parse(d))
        )
      )
        throw Error('Calendar needs ISO dates')
      delete option.xAxis
      delete option.yAxis
      option.calendar = {
        range: o.range ?? [dates[0], dates.at(-1)],
        cellSize: ['auto', 22],
        top: 50,
        left: 50,
        right: 20,
        dayLabel: { firstDay: 1 },
        yearLabel: { show: false }
      }
      option.visualMap = {
        min: Math.min(0, ...values.filter((v) => v !== null)),
        max: Math.max(1, ...values.filter((v) => v !== null)),
        orient: 'horizontal',
        bottom: 0,
        left: 'center',
        calculable: true,
        inRange: { color: ['#e2edf5', colors[0]] }
      }
      option.tooltip.trigger = 'item'
      option.series = [
        {
          type: 'heatmap',
          coordinateSystem: 'calendar',
          data: rows
            .filter((r) => number(r, 'value') !== null)
            .map((r) => [r[field('date')], number(r, 'value')])
        }
      ]
      break
    }
    case 'bullet':
    case 'dumbbell': {
      option.xAxis = { type: 'value' }
      option.yAxis = {
        type: 'category',
        data: rows.map((r) => String(r[field('category')]))
      }
      option.series = [
        {
          type: 'custom',
          name: kind,
          encode: { x: [1, 2], y: 0 },
          data: rows.map((r, i) => [
            i,
            number(r, kind === 'bullet' ? 'value' : 'before'),
            number(r, kind === 'bullet' ? 'target' : 'after')
          ]),
          renderItem: (p, api) => {
            if (
              !Number.isFinite(numeric(api.value(1))) ||
              !Number.isFinite(numeric(api.value(2)))
            )
              return
            const a = api.coord([api.value(1), api.value(0)]),
              b = api.coord([api.value(2), api.value(0)]),
              zero = api.coord([0, api.value(0)])
            return {
              type: 'group',
              children:
                kind === 'bullet'
                  ? [
                      {
                        type: 'rect',
                        shape: {
                          x: Math.min(zero[0], a[0]),
                          y: a[1] - 8,
                          width: Math.abs(a[0] - zero[0]),
                          height: 16
                        },
                        style: { fill: colors[0] }
                      },
                      {
                        type: 'line',
                        shape: {
                          x1: b[0],
                          x2: b[0],
                          y1: b[1] - 14,
                          y2: b[1] + 14
                        },
                        style: { stroke: colors[3], lineWidth: 3 }
                      }
                    ]
                  : [
                      {
                        type: 'line',
                        shape: { x1: a[0], y1: a[1], x2: b[0], y2: b[1] },
                        style: { stroke: colors[2], lineWidth: 3 }
                      },
                      {
                        type: 'circle',
                        shape: { cx: a[0], cy: a[1], r: 6 },
                        style: { fill: colors[0] }
                      },
                      {
                        type: 'circle',
                        shape: { cx: b[0], cy: b[1], r: 6 },
                        style: { fill: colors[1] }
                      }
                    ]
            }
          }
        }
      ]
      break
    }
    case 'donut':
      if (data.some((r) => r.value < 0))
        throw Error('Composition requires non-negative values')
      delete option.xAxis
      delete option.yAxis
      option.tooltip.trigger = 'item'
      option.series = [
        {
          type: 'pie',
          radius: ['48%', '74%'],
          data,
          stillShowZeroSum: false,
          label: { formatter: '{b}: {d}%' }
        }
      ]
      break
    case 'scatter-bubble':
      option.xAxis = { type: 'value', name: label('x') }
      option.yAxis = { ...option.yAxis, name: label('y') }
      option.brush = {
        toolbox: ['rect', 'clear'],
        xAxisIndex: 0,
        yAxisIndex: 0
      }
      option.dataZoom = [
        { type: 'inside', xAxisIndex: 0 },
        { type: 'inside', yAxisIndex: 0 }
      ]
      option.tooltip.trigger = 'item'
      {
        const max = Math.max(1, ...rows.map((r) => number(r, 'size') ?? 0))
        option.series = [
          {
            type: 'scatter',
            data: rows
              .filter((r) => number(r, 'x') !== null && number(r, 'y') !== null)
              .map((r) => ({
                name: String(r[field('category')] ?? ''),
                value: [number(r, 'x'), number(r, 'y'), number(r, 'size') ?? 1]
              })),
            symbolSize: (v) => 8 + Math.sqrt(Math.max(0, v[2]) / max) * 34
          }
        ]
      }
      break
    case 'matrix-heatmap': {
      const ys = unique(rows.map((r) => r[field('series')]))
      option.yAxis = { type: 'category', data: ys }
      option.tooltip.trigger = 'item'
      option.grid.bottom = 80
      option.visualMap = {
        min: Math.min(0, ...values.filter((v) => v !== null)),
        max: Math.max(1, ...values.filter((v) => v !== null)),
        calculable: true,
        orient: 'horizontal',
        bottom: 0,
        left: 'center',
        inRange: { color: ['#edf4fa', colors[0]] }
      }
      option.series = [
        {
          type: 'heatmap',
          data: rows
            .filter((r) => number(r, 'value') !== null)
            .map((r) => [
              names.indexOf(String(r[field('category')])),
              ys.indexOf(String(r[field('series')])),
              number(r, 'value')
            ]),
          label: { show: true }
        }
      ]
      break
    }
    case 'funnel':
      if (data.some((r) => r.value < 0))
        throw Error('Funnel requires non-negative values')
      delete option.xAxis
      delete option.yAxis
      option.tooltip.trigger = 'item'
      option.series = [
        {
          type: 'funnel',
          sort: 'none',
          left: '15%',
          width: '70%',
          top: 16,
          bottom: 40,
          gap: 3,
          data,
          label: { show: true, position: 'inside', formatter: '{b}: {c}' }
        }
      ]
      break
    case 'radar': {
      delete option.xAxis
      delete option.yAxis
      option.tooltip.trigger = 'item'
      option.radar = {
        indicator: names.map((n) => ({
          name: n,
          max:
            o.max ??
            Math.max(
              1,
              ...rows
                .filter((r) => String(r[field('category')]) === n)
                .map((r) => number(r, 'value') ?? 0)
            )
        })),
        radius: '65%'
      }
      option.series = [
        {
          type: 'radar',
          data: seriesNames.map((n) => ({ name: n, value: seriesData(n) }))
        }
      ]
      break
    }
    default:
      throw Error('Unsupported chart component')
  }
  return option
}
