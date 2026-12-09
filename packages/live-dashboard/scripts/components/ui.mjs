import { numeric } from './model.mjs'
export const words = {
  en: {
    pageSize: 'Rows per page',
    start: 'Start',
    total: 'Total',
    cumulative: 'Cumulative %',
    count: 'Count',
    quartiles: 'Quartiles',
    outliers: 'Outliers',
    search: 'Search returned rows',
    apply: 'Apply',
    clear: 'Clear',
    previous: 'Previous',
    next: 'Next',
    export: 'Export CSV',
    empty: 'No data',
    error: 'Unable to display this component',
    loading: 'Loading',
    returned: 'Returned rows',
    freeze: 'Freeze columns',
    all: 'All',
    sort: 'Sort',
    limit: 'Top N',
    from: 'From',
    to: 'To',
    invalid: 'Enter a valid range',
    details: 'Details',
    close: 'Close',
    copy: 'Copy values',
    copied: 'Copied',
    noTarget: 'Target not available',
    allTime: 'All time',
    recent7: 'Last 7 days',
    recent30: 'Last 30 days',
    status: 'Selected',
    on: 'On',
    off: 'Off',
    columns: 'Columns'
  },
  'zh-Hans': {
    pageSize: '每页行数',
    start: '起点',
    total: '合计',
    cumulative: '累计占比',
    count: '样本数',
    quartiles: '四分位分布',
    outliers: '离群值',
    search: '搜索已返回数据',
    apply: '应用',
    clear: '清空',
    previous: '上一页',
    next: '下一页',
    export: '导出 CSV',
    empty: '暂无数据',
    error: '组件无法展示',
    loading: '正在加载',
    returned: '已返回行数',
    freeze: '冻结列数',
    all: '全部',
    sort: '排序',
    limit: '显示数量',
    from: '开始',
    to: '结束',
    invalid: '请输入有效区间',
    details: '查看明细',
    close: '关闭',
    copy: '复制数值',
    copied: '已复制',
    noTarget: '未设置目标',
    allTime: '全部时间',
    recent7: '近 7 天',
    recent30: '近 30 天',
    status: '已选择',
    on: '开启',
    off: '关闭',
    columns: '显示列'
  },
  'zh-Hant': {
    pageSize: '每頁列數',
    start: '起點',
    total: '合計',
    cumulative: '累計佔比',
    count: '樣本數',
    quartiles: '四分位分布',
    outliers: '離群值',
    search: '搜尋已返回資料',
    apply: '套用',
    clear: '清空',
    previous: '上一頁',
    next: '下一頁',
    export: '匯出 CSV',
    empty: '暫無資料',
    error: '元件無法顯示',
    loading: '正在載入',
    returned: '已返回列數',
    freeze: '凍結欄數',
    all: '全部',
    sort: '排序',
    limit: '顯示數量',
    from: '開始',
    to: '結束',
    invalid: '請輸入有效區間',
    details: '查看明細',
    close: '關閉',
    copy: '複製數值',
    copied: '已複製',
    noTarget: '未設定目標',
    allTime: '全部時間',
    recent7: '近 7 天',
    recent30: '近 30 天',
    status: '已選擇',
    on: '開啟',
    off: '關閉',
    columns: '顯示欄'
  }
}
export function el(tag, text, cls) {
  const e = document.createElement(tag)
  if (text !== undefined) e.textContent = String(text)
  if (cls) e.className = cls
  return e
}
export function button(text, onClick, attrs = {}) {
  const e = el('button', text)
  e.type = 'button'
  Object.assign(e, attrs)
  e.dataset.componentButton = attrs.key ?? text.replace(/[↑↓↕▸▾]/g, '').trim()
  e.onclick = onClick
  return e
}
export function input(type, label, value, change) {
  const e = el('input')
  e.type = type
  e.setAttribute('aria-label', label)
  e.dataset.focus = label
  if (type === 'search') e.placeholder = label
  e.value = value ?? ''
  if (change) e.addEventListener('input', () => change(e.value))
  return e
}
export function select(label, choices, value, change) {
  const e = el('select')
  e.setAttribute('aria-label', label)
  e.dataset.focus = label
  for (const c of choices) {
    const o = el('option', typeof c === 'object' ? c.label : c)
    o.value = typeof c === 'object' ? String(c.value) : String(c)
    e.append(o)
  }
  e.value = String(value ?? '')
  e.addEventListener('change', () => change(e.value))
  return e
}
export function format(value, options = {}) {
  const n = numeric(value)
  if (n === null) return value == null ? '—' : String(value)
  return new Intl.NumberFormat(options.locale ?? 'en', {
    maximumFractionDigits: options.decimals ?? 2,
    ...(options.format === 'percent'
      ? { style: 'percent' }
      : options.format === 'currency'
      ? { style: 'currency', currency: options.currency ?? 'USD' }
      : {})
  }).format(n)
}
export function csv(rows, columns) {
  const quote = (v) =>
    '"' +
    String(v ?? '')
      .replace(/^[=+@\-\t\r]/, "'$&")
      .replaceAll('"', '""') +
    '"'
  return [
    columns.map((c) => quote(c.label)),
    ...rows.map((r) => columns.map((c) => quote(r[c.key])))
  ]
    .map((r) => r.join(','))
    .join('\r\n')
}
export function downloadCSV(rows, columns) {
  const url = URL.createObjectURL(
      new Blob(['\ufeff' + csv(rows, columns)], {
        type: 'text/csv;charset=utf-8'
      })
    ),
    a = el('a')
  a.href = url
  a.download = 'component-data.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export function simpleTable(rows, columns) {
  const table = el('table'),
    head = el('tr')
  for (const c of columns) head.append(el('th', c.label))
  const thead = el('thead')
  thead.append(head)
  table.append(thead)
  const body = el('tbody')
  for (const r of rows) {
    const tr = el('tr')
    columns.forEach((c) =>
      tr.append(
        el(
          'td',
          typeof r[c.key] === 'number' ? format(r[c.key], c) : r[c.key] ?? '—'
        )
      )
    )
    body.append(tr)
  }
  table.append(body)
  return table
}
