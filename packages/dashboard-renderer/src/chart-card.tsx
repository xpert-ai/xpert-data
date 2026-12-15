import * as React from 'react'
import type { ECharts } from 'echarts/core'
import {
  Button, ChartNoAxesCombined, Checkbox, Database, Dialog, DialogContent, DialogDescription, DialogTitle,
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, Image, MoreHorizontal,
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from '@xpert-ai/plugin-shadcn-ui'
import { Plot } from './chart'
import { DataGrid } from './data-table'
import { i18n, t } from './i18n'
import { palette, type Presentation, type PlotError } from './plot'
import type { Chart, ChartType, Row } from './protocol'

const types: ChartType[] = ['bar', 'line', 'area', 'pie', 'scatter']

function imageOf(plot: ECharts, title: string) {
  const theme = palette()
  const body = plot.renderToCanvas({ pixelRatio: 2, backgroundColor: theme.background })
  const image = document.createElement('canvas')
  image.width = body.width + 48
  image.height = body.height + 104
  const ctx = image.getContext('2d')!
  ctx.fillStyle = theme.background
  ctx.fillRect(0, 0, image.width, image.height)
  ctx.font = '600 30px ' + theme.fontFamily
  ctx.fillStyle = theme.text
  ctx.fillText(title, 24, 52, body.width)
  ctx.drawImage(body, 24, 80)
  return image
}

export function ChartCard({ chart, rows, source }: { chart: Chart; rows: Row[]; source: Row[] }) {
  const initial = { type: chart.type, labels: rows.length <= 12 && chart.type !== 'scatter' }
  const [settings, setSettings] = React.useState<Presentation>(initial)
  const [draft, setDraft] = React.useState(settings)
  const [dialog, setDialog] = React.useState<'edit' | 'data' | 'copy' | null>(null)
  const [invalid, setInvalid] = React.useState<PlotError>()
  const [copied, setCopied] = React.useState(false)
  const [png, setPng] = React.useState('')
  const [plot, setPlot] = React.useState<ECharts | null>(null)
  const trigger = React.useRef<HTMLButtonElement>(null)
  const { x, y, color } = chart.encodings
  const fields = [...new Map((color ? [x, y, color] : [x, y]).map(field => [field.field, field])).values()]
  React.useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 2200)
    return () => clearTimeout(timer)
  }, [copied])
  async function copy() {
    if (!plot) return
    const canvas = imageOf(plot, chart.title)
    try {
      const blob = new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(), 'image/png'))
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      setCopied(true)
    } catch {
      // Some hosts disallow clipboard access in sandboxed frames. Keep the sandbox intact.
      setPng(canvas.toDataURL())
      setDialog('copy')
    }
  }
  return <section className="panel" data-layout-block-id={`chart:${chart.id}`}>
    <header>
      <h2>{chart.title}</h2>
      {copied && <span role="status">{t('copied')}</span>}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button ref={trigger} size="icon" variant="ghost" aria-label={t('actions')} title={t('actions')}><MoreHorizontal/></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="chart-menu">
          <DropdownMenuItem onSelect={() => { setDraft(settings); setDialog('edit') }}><ChartNoAxesCombined/>{t('edit')}</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setDialog('data')}><Database/>{t('data')}</DropdownMenuItem>
          <DropdownMenuItem disabled={!plot} onSelect={copy}><Image/>{t('copy')}</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
    <Plot chart={chart} rows={rows} settings={settings} instance={setPlot}/>
    <Dialog open={dialog !== null} onOpenChange={open => { if (!open) { setDialog(null); setPng('') } }}>
      {dialog && <DialogContent className="chart-dialog" onCloseAutoFocus={event => { event.preventDefault(); trigger.current?.focus() }}>
        <DialogTitle>{chart.title}</DialogTitle>
        <DialogDescription>{dialog === 'data' ? t('source', { total: i18n.number(source.length) })
          : dialog === 'copy' ? t('blocked') : t('preview')}</DialogDescription>
        {dialog === 'data' && <DataGrid title={chart.title} fields={fields} rows={source} measure={y.field}/>}
        {dialog === 'copy' && <>
          <img alt={chart.title} src={png}/>
          <footer><Button asChild><a download={chart.title + '.png'} href={png}>{t('download')}</a></Button></footer>
        </>}
        {dialog === 'edit' && <>
          <div className="options">
            <Select value={draft.type} onValueChange={value => setDraft({ ...draft, type: value as ChartType })}>
              <SelectTrigger aria-label={t('chartType')}><SelectValue/></SelectTrigger>
              <SelectContent>{types.map(type => <SelectItem key={type} value={type}>{t(type)}</SelectItem>)}</SelectContent>
            </Select>
            <label><Checkbox checked={draft.labels} onCheckedChange={value => setDraft({ ...draft, labels: value === true })}/>{t('labels')}</label>
          </div>
          <Plot chart={chart} rows={rows} settings={draft} onError={setInvalid}/>
          <footer>
            <Button variant="outline" onClick={() => setDraft(initial)}>{t('reset')}</Button>
            <Button disabled={!!invalid} onClick={() => { setSettings(draft); setDialog(null) }}>{t('apply')}</Button>
          </footer>
        </>}
      </DialogContent>}
    </Dialog>
  </section>
}
