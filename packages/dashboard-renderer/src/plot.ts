import type { EChartsCoreOption } from 'echarts/core'
import { display, fieldName, i18n } from './i18n'
import type { Chart, Row, Value } from './protocol'

export type PlotError = 'empty' | 'invalidPie' | 'tooMany' | 'duplicate' | 'missing'
export interface Presentation { type: Chart['type']; labels: boolean }

/** Read actual host colors. ECharts also uses these for highlights and canvas exports. */
export function palette() {
  const style = getComputedStyle(document.documentElement)
  const color = (name: string) => style.getPropertyValue('--' + name).trim()
  return {
    colors: [1, 2, 3, 4, 5].map(index => color('chart-' + index)),
    primary: color('primary'), text: color('foreground'), muted: color('muted-foreground'), grid: color('border'),
    background: color('card'), fontFamily: style.fontFamily
  }
}

export function plotOptions(chart: Chart, rows: Row[], { type, labels }: Presentation, width: number):
  { option: EChartsCoreOption } | { error: PlotError } {
  const { x, y, color } = chart.encodings
  const grouped = !!color && color.field !== x.field
  const points = rows.map(row => ({
    x: row[x.field], y: row[y.field] as number | null, group: grouped ? row[color.field] : null
  }))
  if (!points.some(point => Number.isFinite(point.y))) return { error: 'empty' }

  const theme = palette()
  const small = width < 420
  const fontSize = small ? 11 : 12
  const legend = {
    type: 'scroll', bottom: 0, left: 'center', width: '94%', icon: 'circle', itemHeight: 8, itemWidth: 8,
    textStyle: { color: theme.muted, fontSize, overflow: 'truncate', width: Math.max(70, width / 3) },
    pageTextStyle: { color: theme.muted }, pageIconColor: theme.text
  }
  const base = {
    color: grouped || type === 'pie' ? theme.colors : [theme.primary], animation: false, textStyle: { fontFamily: theme.fontFamily, color: theme.text },
    tooltip: {
      // Data labels are untrusted. Keep them on the canvas, never in an HTML tooltip.
      renderMode: 'richText', confine: true, backgroundColor: theme.background, borderColor: theme.grid,
      textStyle: { color: theme.text, fontSize }, valueFormatter: display
    }
  }
  if (type === 'pie') {
    if (points.some(p => p.y !== null && p.y < 0) || !points.some(p => p.y !== null && p.y > 0)) return { error: 'invalidPie' }
    const directLabels = labels && !small && points.length <= 8
    return { option: { ...base, legend: directLabels ? undefined : legend, series: [{
      type: 'pie', radius: ['38%', small ? '61%' : '70%'], center: ['50%', directLabels ? '50%' : '44%'],
      itemStyle: { borderWidth: 2, borderColor: theme.background, borderRadius: 3 },
      label: { show: labels, color: theme.text, fontSize, formatter: directLabels ? '{b}   {d}%' : '{d}%', overflow: 'truncate', width: Math.max(70, width * 0.24) },
      labelLayout: { hideOverlap: true },
      data: points.filter(p => p.y !== null).map(p => ({
        name: grouped ? display(p.x) + ' · ' + display(p.group) : display(p.x), value: p.y
      }))
    }] } }
  }

  // Preserve the provider order and keep gaps null. Never aggregate a second time in the view.
  const groups = new Map<Value, typeof points>()
  const categories = new Map<Value, number>()
  for (const point of points) {
    if (!categories.has(point.x)) categories.set(point.x, categories.size)
    if (!groups.has(point.group)) groups.set(point.group, [])
    groups.get(point.group)!.push(point)
  }
  const scatter = type === 'scatter'
  if (groups.size > 100 || (!scatter && categories.size * groups.size > 200000)) return { error: 'tooMany' }
  const numericX = scatter && points.every(p => p.x == null || typeof p.x === 'number')
  // A scatter dataset may contain several observations per x. Do not silently
  // overwrite them when previewing a categorical chart in the local editor.
  if (!scatter && [...groups.values()].some(items => new Set(items.map(p => p.x)).size !== items.length))
    return { error: 'duplicate' }
  if (numericX && !points.some(p => p.x != null && p.y != null)) return { error: 'empty' }
  const names = [...categories.keys()].map(display)
  const series = [...groups].map(([key, items]) => {
    const name = grouped ? display(key) : fieldName(y)
    const label = { show: labels, position: 'top', color: theme.text, fontSize,
      formatter: ({ value }: { value: number | [number, number] }) => display(Array.isArray(value) ? value[1] : value) }
    const shared = { name, label, labelLayout: { hideOverlap: true } }
    if (scatter) return { ...shared, type: 'scatter', symbolSize: 9,
      data: items.filter(p => p.y !== null && (!numericX || p.x !== null)).map(p => [numericX ? p.x : categories.get(p.x), p.y]) }
    const data = Array<number | null>(categories.size).fill(null)
    for (const p of items) data[categories.get(p.x)!] = p.y
    if (type === 'bar') return { ...shared, type: 'bar', data, barMaxWidth: 54, itemStyle: { borderRadius: [4, 4, 0, 0] } }
    return { ...shared, type: 'line', data, symbol: 'circle', symbolSize: 7, showSymbol: names.length < 40,
      lineStyle: { width: 2.5 }, areaStyle: type === 'area' ? { opacity: 0.15 } : undefined }
  })

  const axisLabel = { color: theme.muted, fontSize, hideOverlap: true }
  const number = new Intl.NumberFormat(i18n.getLocale(), { maximumSignificantDigits: 10 })
  return { option: {
    ...base, series, legend: grouped ? legend : undefined,
    tooltip: { ...base.tooltip, trigger: scatter ? 'item' : 'axis', axisPointer: { type: type === 'bar' ? 'shadow' : 'line' } },
    grid: { containLabel: true, left: 6, right: 14, top: 46, bottom: grouped ? 58 : 30 },
    xAxis: {
      type: numericX ? 'value' : 'category', data: numericX ? undefined : names,
      name: fieldName(x), nameLocation: 'middle', nameGap: 32, nameTextStyle: { ...axisLabel, overflow: 'truncate', width: width * 0.7 },
      axisLabel: { ...axisLabel, width: Math.max(50, width / 5), overflow: 'truncate' },
      axisLine: { lineStyle: { color: theme.grid } }, axisTick: { show: false }, splitLine: { show: false }
    },
    yAxis: {
      type: 'value', name: fieldName(y), nameGap: 28, nameTextStyle: { ...axisLabel, align: 'left', overflow: 'truncate', width: width * 0.75 },
      axisLabel: { ...axisLabel, formatter: (value: number) => number.format(value) },
      splitLine: { lineStyle: { color: theme.grid, opacity: 0.65, type: 'dashed' } }
    }
  } }
}
