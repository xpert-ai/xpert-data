;(async () => {
  const charts = function renderHotelCharts(summary, formatRate) {
    const svgNS = 'http://www.w3.org/2000/svg'
    function shape(name, attrs, text) {
      const element = document.createElementNS(svgNS, name)
      for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, String(value))
      if (text !== undefined) element.textContent = text
      return element
    }
    const trend = document.getElementById('plot-month')
    const channel = document.getElementById('plot-channel')
    trend.replaceChildren()
    channel.replaceChildren()
    const months = summary.month.slice(-12)
    const rates = months.flatMap((month) => (month.rate === null ? [] : [month.rate]))
    if (rates.length) {
      const mean = summary.cancelRate
      const low = Math.max(0, Math.floor((Math.min(...rates, mean) - 0.015) * 20) / 20)
      const high = Math.min(1, Math.ceil((Math.max(...rates, mean) + 0.015) * 20) / 20)
      const y = (rate) => 14 + (120 * (high - rate)) / (high - low)
      const index = (month) => Number(month.label.slice(0, 4)) * 12 + Number(month.label.slice(5))
      const first = index(months[0]),
        last = index(months[months.length - 1])
      const x = (month) => (first === last ? 200 : 38 + (330 * (index(month) - first)) / (last - first))
      const svg = shape('svg', {
        viewBox: '0 0 394 162',
        role: 'img',
        'aria-label': '按到店月份统计的取消率，虚线为当前筛选的整体取消率',
      })
      for (const tick of [high, (low + high) / 2, low]) {
        svg.append(
          shape('line', { x1: 38, x2: 368, y1: y(tick), y2: y(tick), class: 'guide' }),
          shape('text', { x: 30, y: y(tick) + 4, 'text-anchor': 'end' }, formatRate(tick)),
        )
      }
      svg.append(shape('line', { x1: 38, x2: 368, y1: y(mean), y2: y(mean), class: 'average' }))
      let path = '',
        previous
      for (const month of months) {
        if (month.rate === null) {
          previous = undefined
          continue
        }
        path += (previous === index(month) - 1 ? 'L' : 'M') + x(month) + ' ' + y(month.rate) + ' '
        previous = index(month)
      }
      svg.append(shape('path', { d: path, class: 'trend-line' }))
      months.forEach((month, i) => {
        if (month.rate !== null) {
          const point = shape('circle', { cx: x(month), cy: y(month.rate), r: 3.5, class: 'point' })
          point.append(
            shape(
              'title',
              {},
              month.label +
                ' · ' +
                formatRate(month.rate) +
                '（' +
                month.cancelled +
                '/' +
                month.known +
                '）',
            ),
          )
          svg.append(point)
        }
        if (i === 0 || i === months.length - 1 || (i % 3 === 0 && i < months.length - 2))
          svg.append(
            shape(
              'text',
              { x: x(month), y: 155, 'text-anchor': 'middle' },
              month.label.slice(2).replace('-', '/'),
            ),
          )
      })
      trend.append(svg)
    } else trend.textContent = '暂无已知取消状态的月度数据'
    const channels = [...summary.channel].sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1) || b.known - a.known)
    for (const group of channels.slice(0, 12)) {
      const row = document.createElement('div')
      row.className = 'channel-row'
      const label = document.createElement('strong'),
        value = document.createElement('b'),
        sample = document.createElement('small')
      label.textContent = group.label === '∅' ? '未提供' : group.label
      value.textContent = group.rate === null ? '—' : formatRate(group.rate)
      sample.textContent = group.cancelled + ' / ' + group.known
      const track = document.createElement('div'),
        fill = document.createElement('div')
      track.className = 'track'
      fill.style.width = (group.rate ?? 0) * 100 + '%'
      track.append(fill)
      row.append(label, value, track, sample)
      channel.append(row)
    }
    if (!channels.length) channel.textContent = '当前筛选没有渠道数据'
  }
  const summarize = function hotelSummary(rows, mapping) {
    for (const field of ['booking_id', 'arrival_date', 'is_cancelled'])
      if (!mapping[field]) throw Error('HOTEL_REQUIRED_FIELD')
    const seen = new Set(),
      groups = {
        month: new Map(),
        channel: new Map(),
        country: new Map(),
        deposit: new Map(),
        lead: new Map(),
        room: new Map(),
      }
    let known = 0,
      cancelled = 0,
      moneyRows = 0,
      cents = 0,
      retainedNights = 0,
      unknown = 0
    const finite = (v) =>
      typeof v === 'number' && Number.isFinite(v)
        ? v
        : typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v)
          ? Number(v)
          : NaN
    for (const row of rows) {
      const id = row[mapping.booking_id],
        date = row[mapping.arrival_date],
        status = row[mapping.is_cancelled]
      if (id === null || id === undefined || String(id) === '' || seen.has(String(id)))
        throw Error('HOTEL_BOOKING_GRAIN_REQUIRED')
      seen.add(String(id))
      if (
        typeof date !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}/.test(date) ||
        !Number.isFinite(Date.parse(date)) ||
        new Date(date).toISOString().slice(0, 10) !== date.slice(0, 10)
      )
        throw Error('HOTEL_DATE_INVALID')
      const cancel = status === true || status === 1 || status === '1',
        retain = status === false || status === 0 || status === '0',
        valid = cancel || retain
      if (valid) known++
      else unknown++
      if (cancel) cancelled++
      if (retain && mapping.adr && mapping.nights) {
        const adr = finite(row[mapping.adr]),
          nights = finite(row[mapping.nights]),
          price = Math.round(adr * 100)
        if (
          Number.isFinite(adr) &&
          adr >= 0 &&
          adr <= 1e9 &&
          Number.isSafeInteger(nights) &&
          nights > 0 &&
          nights <= 3650 &&
          Math.abs(price / 100 - adr) < 1e-7
        ) {
          moneyRows++
          cents += price * nights
          retainedNights += nights
          if (!Number.isSafeInteger(cents)) throw Error('HOTEL_AMOUNT_RANGE')
        }
      }
      const dim = (role) => (mapping[role] ? String(row[mapping[role]] ?? '∅') : '∅')
      const lead = mapping.lead_time ? finite(row[mapping.lead_time]) : NaN
      const keys = {
        month: date.slice(0, 7),
        channel: dim('channel'),
        country: dim('country'),
        deposit: dim('deposit_type'),
        lead:
          !Number.isFinite(lead) || lead < 0
            ? '∅'
            : lead <= 7
              ? '0–7'
              : lead <= 30
                ? '8–30'
                : lead <= 90
                  ? '31–90'
                  : '>90',
        room:
          mapping.reserved_room && mapping.assigned_room
            ? `${dim('reserved_room')} → ${dim('assigned_room')}`
            : '∅',
      }
      for (const key of Object.keys(groups)) {
        const g = groups[key].get(keys[key]) ?? { total: 0, known: 0, cancelled: 0 }
        g.total++
        if (valid) g.known++
        if (cancel) g.cancelled++
        groups[key].set(keys[key], g)
      }
    }
    const series = (key) =>
      [...groups[key]]
        .map(([label, g]) => ({ label, ...g, rate: g.known ? g.cancelled / g.known : null }))
        .sort((a, b) =>
          key === 'month'
            ? a.label.localeCompare(b.label)
            : b.total - a.total || a.label.localeCompare(b.label),
        )
    const retained = known - cancelled,
      moneyAvailable = retained > 0 && moneyRows === retained
    return {
      total: rows.length,
      known,
      unknown,
      cancelled,
      retained,
      cancelRate: known ? cancelled / known : null,
      roomValue: moneyAvailable ? cents / 100 : null,
      weightedAdr: moneyAvailable && retainedNights ? cents / 100 / retainedNights : null,
      moneyRows,
      month: series('month'),
      channel: series('channel'),
      country: series('country'),
      deposit: series('deposit'),
      lead: series('lead'),
      room: series('room'),
    }
  }
  const mapping = Object.fromEntries(
    [
      'booking_id',
      'arrival_date',
      'is_cancelled',
      'adr',
      'nights',
      'hotel',
      'channel',
      'lead_time',
      'deposit_type',
      'country',
      'reserved_room',
      'assigned_room',
    ].map((key) => [key, key]),
  )
  const live = window.xpertLiveArtifact
  const fmt = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 }),
    pct = new Intl.NumberFormat('zh-CN', { style: 'percent', maximumFractionDigits: 1 })
  let rows = []
  const set = (id, text) => (document.getElementById(id).textContent = text)
  const empty = (message) => {
    for (const id of ['total', 'cancel', 'retained', 'value']) set(id, '—')
    for (const id of ['month', 'lead', 'channel', 'deposit', 'country', 'room'])
      document.getElementById('plot-' + id).replaceChildren()
    document.getElementById('rows').replaceChildren()
    set('period', '')
    set('mean', '')
    document.getElementById('error').setAttribute('role', 'alert')
    set('error', message)
  }
  function render() {
    try {
      const from = document.getElementById('from').value,
        to = document.getElementById('to').value
      if (from && to && from > to) throw Error('开始日期不能晚于结束日期')
      const selected = rows.filter((r) => {
        const date = String(r[mapping.arrival_date]).slice(0, 10)
        return (
          (!from || date >= from) &&
          (!to || date <= to) &&
          ['hotel', 'channel', 'country'].every(
            (k) =>
              !document.getElementById(k).value || String(r[mapping[k]]) === document.getElementById(k).value,
          )
        )
      })
      const s = summarize(selected, mapping)
      set('total', fmt.format(s.total))
      set('cancel', s.cancelRate === null ? '—' : pct.format(s.cancelRate))
      set('retained', fmt.format(s.retained))
      set('value', s.roomValue === null ? '—' : fmt.format(s.roomValue))
      document.getElementById('error').setAttribute('role', 'status')
      set(
        'error',
        s.total
          ? (s.unknown ? '取消状态未知 ' + s.unknown + ' 条 · ' : '') + '房费有效样本 ' + s.moneyRows + ' 条'
          : '当前筛选没有预订。',
      )
      const span = s.month.length ? [s.month[0].label, s.month[s.month.length - 1].label] : []
      set('period', [...new Set(span)].join(' — '))
      set('mean', s.cancelRate === null ? '整体取消率暂无数据' : '整体取消率 ' + pct.format(s.cancelRate))
      charts(s, (rate) => pct.format(rate))
      for (const key of ['lead', 'deposit', 'country', 'room']) {
        const data = s[key],
          max = Math.max(1, ...data.map((d) => d.total))
        document.getElementById('plot-' + key).replaceChildren(
          ...data.slice(0, 12).map((d) => {
            const el = document.createElement('div')
            el.className = 'row'
            const label = document.createElement('span')
            label.textContent = d.label === '∅' ? '未提供' : d.label
            const bar = document.createElement('div')
            bar.className = 'bar'
            bar.style.width = (d.total / max) * 100 + '%'
            const value = document.createElement('span')
            value.className = 'rate'
            value.textContent =
              d.total + ' / ' + (d.rate === null ? '—' : pct.format(d.rate)) + ' (n=' + d.known + ')'
            el.append(label, bar, value)
            return el
          }),
        )
      }
      document.getElementById('rows').replaceChildren(
        ...selected.slice(0, 100).map((r) => {
          const tr = document.createElement('tr')
          for (const key of ['booking_id', 'arrival_date', 'is_cancelled', 'hotel', 'channel', 'country']) {
            const td = document.createElement('td')
            td.textContent = String(r[mapping[key]] ?? '—')
            tr.append(td)
          }
          return tr
        }),
      )
    } catch (e) {
      empty(e.message)
    }
  }
  function receive(dataset) {
    try {
      if (
        !dataset.completeness ||
        dataset.completeness.truncated ||
        dataset.completeness.scope !== 'full_query_result' ||
        dataset.completeness.totalAccuracy !== 'exact'
      )
        throw Error('查询结果不完整，暂停展示汇总；请缩小数据范围。')
      rows = dataset.rows
      summarize(rows, mapping)
      for (const key of ['hotel', 'channel', 'country']) {
        const select = document.getElementById(key),
          previous = select.value
        select.replaceChildren(
          new Option('全部', ''),
          ...(mapping[key]
            ? [
                ...new Set(
                  rows
                    .map((r) => r[mapping[key]])
                    .filter((v) => v !== null && v !== undefined)
                    .map(String),
                ),
              ]
                .sort()
                .map((v) => new Option(v, v))
            : []),
        )
        select.value = previous
        select.disabled = !mapping[key]
      }
      set(
        'freshness',
        '数据更新 ' + new Date(dataset.freshness.sourceFetchedAt).toLocaleString('zh-CN', { hour12: false }),
      )
      render()
    } catch (e) {
      rows = []
      empty(e.message)
    }
  }
  for (const id of ['from', 'to', 'hotel', 'channel', 'country'])
    document.getElementById(id).addEventListener('change', render)
  try {
    const context = await live.ready()
    document.body.classList.toggle('dark', context.theme === 'dark')
    if (context.bindingIds.length !== 1) throw Error('HOTEL_BINDING_REQUIRED')
    live.subscribe(context.bindingIds[0], receive)
    await live.query(context.bindingIds[0], { ...context.defaults })
  } catch (e) {
    empty(e.message)
  }
})()
