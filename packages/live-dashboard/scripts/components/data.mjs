import { numeric, sum, unique } from './model.mjs'
import {
  el,
  button,
  input,
  select,
  format,
  simpleTable,
  downloadCSV
} from './ui.mjs'
export function resizeFrozenColumns(root) {
  const table = root.querySelector('table[data-freeze-columns]')
  if (!table) return
  const widths = [...table.querySelector('tr').children].map(
    (cell) => cell.getBoundingClientRect().width
  )
  for (const row of table.rows) {
    let left = 0
    ;[...row.cells].forEach((cell, index) => {
      if (cell.classList.contains('xp-frozen')) cell.style.left = left + 'px'
      left += widths[index] ?? 0
    })
  }
}
export function renderData(root, kind, rows, c, state, rerender, t) {
  const f = c.fields ?? {},
    o = c.options ?? {},
    field = (k) => f[k] ?? k,
    n = (r, k) => numeric(r[field(k)]),
    columns =
      o.columns ??
      Object.entries(f).map(([role, key]) => ({
        key,
        label: o.labels?.[role] ?? key
      }))
  const toolbar = el('div', undefined, 'xp-toolbar'),
    body = el('div', undefined, 'xp-body')
  root.append(toolbar, body)
  const search = () => {
    toolbar.append(
      input('search', t.search, state.search ?? '', (v) => {
        state.search = v
        state.page = 0
        rerender()
      })
    )
    return rows.filter((r) =>
      Object.values(r).some((v) =>
        String(v ?? '')
          .toLocaleLowerCase()
          .includes((state.search ?? '').toLocaleLowerCase())
      )
    )
  }
  if (kind === 'detail-table') {
    let result = search()
    state.filters ??= {}
    state.hidden ??= []
    result = result.filter((r) =>
      columns.every(
        (col) =>
          !state.filters[col.key] ||
          String(r[col.key] ?? '')
            .toLocaleLowerCase()
            .includes(state.filters[col.key].toLocaleLowerCase())
      )
    )
    if (state.sort)
      result.sort((a, b) => {
        const av = numeric(a[state.sort]),
          bv = numeric(b[state.sort])
        return (
          (av !== null && bv !== null
            ? av - bv
            : String(a[state.sort] ?? '').localeCompare(
                String(b[state.sort] ?? '')
              )) * (state.desc ? -1 : 1)
        )
      })
    toolbar.append(
      el('span', t.freeze),
      select(t.freeze, [0, 1, 2, 3], state.freeze ?? 1, (v) => {
        state.freeze = Number(v)
        rerender()
      }),
      button(t.export, () =>
        downloadCSV(
          result,
          columns.filter((c) => !state.hidden.includes(c.key))
        )
      )
    )
    const manager = el('details'),
      summary = el('summary', t.columns)
    manager.append(summary)
    columns.forEach((col) => {
      const l = el('label'),
        box = input('checkbox', col.label, '')
      box.checked = !state.hidden.includes(col.key)
      box.addEventListener('change', () => {
        state.hidden = box.checked
          ? state.hidden.filter((k) => k !== col.key)
          : [...state.hidden, col.key]
        rerender()
      })
      l.append(box, el('span', col.label))
      manager.append(l)
    })
    toolbar.append(manager)
    const shown = columns.filter((col) => !state.hidden.includes(col.key)),
      table = el('table'),
      thead = el('thead'),
      heading = el('tr'),
      filters = el('tr')
    table.dataset.freezeColumns = ''
    shown.forEach((col, index) => {
      const th = el('th')
      th.append(
        button(
          col.label +
            (state.sort === col.key ? (state.desc ? ' ↓' : ' ↑') : ' ↕'),
          () => {
            if (state.sort === col.key && state.desc) {
              state.sort = null
            } else if (state.sort === col.key) state.desc = true
            else {
              state.sort = col.key
              state.desc = false
            }
            rerender()
          },
          { key: 'sort:' + col.key }
        )
      )
      const filter = el('th')
      filter.append(
        input('search', col.label, state.filters[col.key], (v) => {
          state.filters[col.key] = v
          state.page = 0
          rerender()
        })
      )
      for (const cell of [th, filter])
        if (index < (state.freeze ?? 1)) {
          cell.classList.add('xp-frozen')
          cell.style.left = index * 160 + 'px'
        }
      heading.append(th)
      filters.append(filter)
    })
    thead.append(heading, filters)
    table.append(thead)
    const tbody = el('tbody'),
      size = state.size ?? 8,
      pages = Math.max(1, Math.ceil(result.length / size))
    state.page = Math.min(state.page ?? 0, pages - 1)
    result.slice(state.page * size, (state.page + 1) * size).forEach((r) => {
      const tr = el('tr')
      shown.forEach((col, index) => {
        const td = el(
          'td',
          typeof r[col.key] === 'number'
            ? format(r[col.key], { ...o, ...col })
            : r[col.key] ?? '—'
        )
        if (index < (state.freeze ?? 1)) {
          td.classList.add('xp-frozen')
          td.style.left = index * 160 + 'px'
        }
        tr.append(td)
      })
      tbody.append(tr)
    })
    table.append(tbody)
    body.classList.add('xp-scroll')
    body.append(table)
    const footer = el('div', undefined, 'xp-toolbar')
    footer.append(
      el(
        'span',
        `${t.returned}: ${result.length} · ${state.page + 1}/${pages}`
      ),
      select(t.pageSize, [8, 20, 50], size, (v) => {
        state.size = Number(v)
        state.page = 0
        rerender()
      }),
      button(
        t.previous,
        () => {
          state.page--
          rerender()
        },
        { disabled: state.page === 0 }
      ),
      button(
        t.next,
        () => {
          state.page++
          rerender()
        },
        { disabled: state.page + 1 >= pages }
      )
    )
    root.append(footer)
    resizeFrozenColumns(root)
    return
  }
  if (kind === 'metric-card' || kind === 'metric-group') {
    body.classList.add('xp-metrics')
    const selected = kind === 'metric-card' ? rows.slice(0, 1) : rows
    selected.forEach((r) => {
      const card = el('div', undefined, 'xp-metric'),
        v = n(r, 'value'),
        before = n(r, 'previous')
      card.append(
        el('span', r[field('label')] ?? c.title, 'xp-muted'),
        el('strong', format(v, o))
      )
      if (before !== null) {
        const delta =
            before === 0 || v === null ? null : (v - before) / Math.abs(before),
          badge = el(
            'span',
            delta === null
              ? '—'
              : `${delta >= 0 ? '+' : ''}${format(delta, {
                  format: 'percent',
                  decimals: 1
                })}`,
            delta < 0 ? 'xp-negative' : 'xp-positive'
          )
        card.append(badge)
      }
      body.append(card)
    })
    if (kind === 'metric-group')
      toolbar.append(
        button(t.copy, async (e) => {
          const target = e.currentTarget
          try {
            await navigator.clipboard.writeText(
              selected
                .map((r) => `${r[field('label')]}: ${format(n(r, 'value'), o)}`)
                .join('\n')
            )
            target.textContent = t.copied
          } catch {
            const text = el(
              'textarea',
              selected
                .map((r) => `${r[field('label')]}: ${format(n(r, 'value'), o)}`)
                .join('\n')
            )
            body.append(text)
            text.select()
          }
        })
      )
    return
  }
  if (kind === 'pivot-table') {
    const groups = unique(rows.map((r) => r[field('group')])),
      cats = unique(rows.map((r) => r[field('category')])),
      series = unique(rows.map((r) => r[field('series')])),
      result = []
    state.collapsed ??= []
    const table = el('table'),
      head = el('tr')
    ;[field('group'), ...series, 'Σ'].forEach((v) => head.append(el('th', v)))
    table.append(head)
    groups.forEach((g) => {
      const subset = rows.filter((r) => String(r[field('group')] ?? '') === g),
        row = el('tr'),
        th = el('th')
      th.append(
        button((state.collapsed.includes(g) ? '▸ ' : '▾ ') + g, () => {
          state.collapsed = state.collapsed.includes(g)
            ? state.collapsed.filter((x) => x !== g)
            : [...state.collapsed, g]
          rerender()
        })
      )
      row.append(th)
      const totals = series.map((s) =>
        sum(
          subset
            .filter((r) => String(r[field('series')] ?? '') === s)
            .map((r) => r[field('value')])
        )
      )
      ;[...totals, sum(totals)].forEach((v) =>
        row.append(el('td', format(v, o)))
      )
      table.append(row)
      if (!state.collapsed.includes(g))
        cats
          .filter((cat) =>
            subset.some((r) => String(r[field('category')] ?? '') === cat)
          )
          .forEach((cat) => {
            const values = series.map((s) =>
                sum(
                  subset
                    .filter(
                      (r) =>
                        String(r[field('category')] ?? '') === cat &&
                        String(r[field('series')] ?? '') === s
                    )
                    .map((r) => r[field('value')])
                )
              ),
              tr = el('tr')
            tr.append(el('td', cat))
            ;[...values, sum(values)].forEach((v) => {
              const td = el('td', format(v, o))
              td.style.background = `color-mix(in srgb,var(--xp-accent) ${Math.min(
                25,
                (Math.abs(v) / Math.max(1, ...totals)) * 25
              )}%,transparent)`
              tr.append(td)
            })
            table.append(tr)
          })
      result.push({
        group: g,
        ...Object.fromEntries(series.map((s, i) => [s, totals[i]])),
        total: sum(totals)
      })
    })
    const tr = el('tr')
    tr.append(el('th', 'Σ'))
    ;[...series, 'total'].forEach((s) =>
      tr.append(el('th', format(sum(result.map((r) => r[s])), o)))
    )
    table.append(tr)
    body.classList.add('xp-scroll')
    body.append(table)
    toolbar.append(
      button(t.export, () =>
        downloadCSV(result, [
          { key: 'group', label: field('group') },
          ...series.map((s) => ({ key: s, label: s })),
          { key: 'total', label: 'Σ' }
        ])
      )
    )
    return
  }
  if (kind === 'ranking') {
    const result = search().sort(
      (a, b) =>
        ((n(b, 'value') ?? 0) - (n(a, 'value') ?? 0)) * (state.asc ? -1 : 1)
    )
    toolbar.append(
      select(
        t.sort,
        [
          { value: 'desc', label: '↓' },
          { value: 'asc', label: '↑' }
        ],
        state.asc ? 'asc' : 'desc',
        (v) => {
          state.asc = v === 'asc'
          rerender()
        }
      ),
      select(t.limit, [5, 10, 20, 50], state.limit ?? 10, (v) => {
        state.limit = Number(v)
        rerender()
      })
    )
    const max = Math.max(1, ...result.map((r) => Math.abs(n(r, 'value') ?? 0)))
    result.slice(0, state.limit ?? 10).forEach((r, i) => {
      const row = el('div', undefined, 'xp-rank'),
        bar = el('div', undefined, 'xp-bar')
      bar.style.width = (Math.abs(n(r, 'value') ?? 0) / max) * 100 + '%'
      if (n(r, 'value') < 0) bar.classList.add('xp-negative-bg')
      const track = el('div', undefined, 'xp-track')
      track.append(bar)
      row.append(
        el('span', `${i + 1}. ${r[field('category')]}`),
        track,
        el('strong', format(n(r, 'value'), o))
      )
      body.append(row)
    })
    return
  }
  if (kind === 'target-progress') {
    rows.forEach((r) => {
      const actual = n(r, 'value'),
        target = n(r, 'target'),
        ratio = actual !== null && target > 0 ? actual / target : null,
        card = el('div', undefined, 'xp-progress'),
        track = el('div', undefined, 'xp-track'),
        bar = el('div', undefined, 'xp-bar')
      bar.style.width =
        ratio === null ? '0%' : Math.max(0, Math.min(1, ratio)) * 100 + '%'
      track.append(bar)
      card.append(
        el('strong', r[field('category')]),
        el('span', `${format(actual, o)} / ${format(target, o)}`),
        track,
        el(
          'strong',
          ratio === null
            ? t.noTarget
            : format(ratio, { format: 'percent', decimals: 1 })
        )
      )
      body.append(card)
    })
    return
  }
  if (kind === 'event-timeline') {
    const result = search().sort(
      (a, b) =>
        String(a[field('date')]).localeCompare(String(b[field('date')])) *
        (state.desc ? -1 : 1)
    )
    toolbar.append(
      button(
        '↕',
        () => {
          state.desc = !state.desc
          rerender()
        },
        { ariaLabel: t.sort }
      )
    )
    body.classList.add('xp-timeline')
    result.forEach((r) => {
      const d = el('details'),
        s = el('summary')
      s.append(el('time', r[field('date')]), el('strong', r[field('label')]))
      d.append(s, el('p', r[field('description')]))
      body.append(d)
    })
    return
  }
  throw Error('Unsupported data component')
}
