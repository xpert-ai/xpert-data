import { el, button, input, select } from './ui.mjs'
export function mountControl(root, kind, c, t) {
  const o = c.options ?? {},
    f = c.fields ?? {},
    valueKey = f.value ?? 'value',
    bar = el('form', undefined, 'xp-toolbar'),
    status = el('p', undefined, 'xp-muted')
  status.setAttribute('aria-live', 'polite')
  root.append(bar, status)
  bar.addEventListener('submit', (event) => event.preventDefault())
  const emit = (operator, value) => {
    status.textContent = `${t.status}: ${
      value === null ? t.all : JSON.stringify(value)
    }`
    c.onFilter?.({ field: valueKey, operator, value })
  }
  const clear = () => {
    bar.reset()
    emit('clear', null)
  }
  if (kind === 'keyword-filter') {
    const x = input('search', c.title, '')
    bar.append(
      x,
      button(t.apply, () => emit('contains', x.value.trim() || null)),
      button(t.clear, () => {
        x.value = ''
        emit('clear', null)
      })
    )
    bar.addEventListener('submit', (e) => {
      e.preventDefault()
      emit('contains', x.value.trim() || null)
    })
    return
  }
  if (kind === 'number-range' || kind === 'date-range') {
    const date = kind === 'date-range',
      a = input(date ? 'date' : 'number', t.from, o.from),
      b = input(date ? 'date' : 'number', t.to, o.to)
    if (!date) {
      a.step = 'any'
      b.step = 'any'
    }
    const apply = () => {
      const x = a.value === '' ? null : date ? a.value : Number(a.value),
        y = b.value === '' ? null : date ? b.value : Number(b.value)
      if (
        (x !== null && y !== null && x > y) ||
        (!date && [x, y].some((v) => v !== null && !Number.isFinite(v)))
      ) {
        status.textContent = t.invalid
        status.setAttribute('role', 'alert')
        return
      }
      status.removeAttribute('role')
      emit('between', [x, y])
    }
    if (date)
      for (const days of [7, 30])
        bar.append(
          button(days === 7 ? t.recent7 : t.recent30, () => {
            const end = new Date(
                o.today ?? new Date().toISOString().slice(0, 10)
              ),
              start = new Date(end)
            start.setUTCDate(start.getUTCDate() - days + 1)
            a.value = start.toISOString().slice(0, 10)
            b.value = end.toISOString().slice(0, 10)
            apply()
          })
        )
    bar.append(
      a,
      el('span', '—'),
      b,
      button(t.apply, apply),
      button(t.clear, () => {
        a.value = ''
        b.value = ''
        emit('clear', null)
      })
    )
    bar.addEventListener('submit', (e) => {
      e.preventDefault()
      apply()
    })
    return
  }
  const choices = (o.choices ?? []).map((v) =>
    typeof v === 'object' ? v : { label: String(v), value: v }
  )
  if (kind === 'option-filter') {
    const search = input('search', t.search, ''),
      list = el('div', undefined, 'xp-options'),
      chosen = new Set()
    bar.append(
      search,
      list,
      button(t.clear, () => {
        chosen.clear()
        draw()
        emit('clear', null)
      })
    )
    function draw() {
      list.replaceChildren()
      for (const choice of choices.filter((v) =>
        v.label.toLocaleLowerCase().includes(search.value.toLocaleLowerCase())
      )) {
        const label = el('label'),
          box = input(
            o.multiple === false ? 'radio' : 'checkbox',
            choice.label,
            ''
          )
        box.name = 'option'
        box.checked = chosen.has(choice.value)
        box.addEventListener('change', () => {
          if (o.multiple === false) chosen.clear()
          box.checked ? chosen.add(choice.value) : chosen.delete(choice.value)
          emit(
            o.multiple === false ? 'eq' : 'in',
            o.multiple === false ? choice.value : [...chosen]
          )
          draw()
        })
        label.append(box, el('span', choice.label))
        list.append(label)
      }
    }
    search.addEventListener('input', draw)
    draw()
    return
  }
  if (kind === 'segmented-filter') {
    bar.setAttribute('role', 'group')
    choices.forEach((choice) => {
      const b = button(choice.label, () => {
        for (const other of bar.querySelectorAll('button'))
          other.setAttribute('aria-pressed', 'false')
        b.setAttribute('aria-pressed', 'true')
        emit('eq', choice.value)
      })
      b.setAttribute('aria-pressed', 'false')
      bar.append(b)
    })
    return
  }
  if (kind === 'toggle-filter') {
    const box = input('checkbox', c.title, '')
    box.setAttribute('role', 'switch')
    box.checked = !!o.defaultValue
    const label = el('label')
    label.append(box, el('span', c.title))
    bar.append(label)
    box.addEventListener('change', () =>
      emit('eq', box.checked ? o.onValue ?? true : o.offValue ?? false)
    )
    return
  }
  throw Error('Unsupported filter component')
}
export function mountLayout(root, kind, c, t) {
  const slots = c.slots ?? [],
    o = c.options ?? {}
  if (kind === 'content-panel') {
    slots.forEach((s) => {
      const section = el('section')
      section.append(el('h3', s.title))
      if (s.element) section.append(s.element)
      root.append(section)
    })
    return
  }
  if (kind === 'tabbed-panel') {
    const tabs = el('div', undefined, 'xp-toolbar')
    tabs.setAttribute('role', 'tablist')
    root.append(tabs)
    const panels = slots.map((s, i) => {
      const p = el('section')
      p.setAttribute('role', 'tabpanel')
      p.hidden = i !== 0
      if (s.element) p.append(s.element)
      root.append(p)
      return p
    })
    slots.forEach((s, i) => {
      const b = button(s.title, () => {
        panels.forEach((p, j) => (p.hidden = i !== j))
        ;[...tabs.children].forEach((b, j) => {
          b.setAttribute('aria-selected', String(i === j))
          b.tabIndex = i === j ? 0 : -1
        })
        c.onResize?.()
      })
      b.setAttribute('role', 'tab')
      b.setAttribute('aria-selected', String(i === 0))
      b.tabIndex = i === 0 ? 0 : -1
      b.addEventListener('keydown', (e) => {
        if (['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) {
          e.preventDefault()
          const j =
            e.key === 'Home'
              ? 0
              : e.key === 'End'
              ? slots.length - 1
              : (i + (e.key === 'ArrowRight' ? 1 : slots.length - 1)) %
                slots.length
          tabs.children[j].click()
          tabs.children[j].focus()
        }
      })
      tabs.append(b)
    })
    return
  }
  if (kind === 'collapsible-panel') {
    slots.forEach((s) => {
      const d = el('details')
      d.open = o.expanded ?? true
      d.append(el('summary', s.title))
      if (s.element) d.append(s.element)
      d.addEventListener('toggle', () => c.onResize?.())
      root.append(d)
    })
    return
  }
  if (kind === 'analysis-note') {
    const note = el('aside', undefined, 'xp-note')
    note.dataset.level = ['info', 'warning', 'success'].includes(o.level)
      ? o.level
      : 'info'
    note.append(el('p', o.text ?? c.title))
    if (o.details) {
      const d = el('details')
      d.append(el('summary', t.details), el('p', o.details))
      note.append(d)
    }
    if (o.dismissible !== false)
      note.append(
        button(t.close, () => {
          note.hidden = true
        })
      )
    root.append(note)
    return
  }
  throw Error('Unsupported layout component')
}
