import * as React from 'react'
import { init, use, type ECharts } from 'echarts/core'
import { BarChart, LineChart, PieChart, ScatterChart } from 'echarts/charts'
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components'
import { LabelLayout } from 'echarts/features'
import { CanvasRenderer } from 'echarts/renderers'
import { plotOptions, type Presentation, type PlotError } from './plot'
import { t } from './i18n'
import type { Chart, Row } from './protocol'

use([CanvasRenderer, GridComponent, TooltipComponent, LegendComponent, LabelLayout, BarChart, LineChart, PieChart, ScatterChart])

export const Appearance = React.createContext(0)

export function Plot({ chart, rows, settings, instance, onError }: {
  chart: Chart; rows: Row[]; settings: Presentation; instance?: (chart: ECharts | null) => void; onError?: (error: PlotError | undefined) => void
}) {
  const container = React.useRef<HTMLDivElement>(null)
  const [error, setError] = React.useState<PlotError>()
  React.useEffect(() => onError?.(error), [onError, error])
  const appearance = React.useContext(Appearance)
  React.useLayoutEffect(() => {
    const element = container.current!
    let plot: ECharts | undefined
    let narrow: boolean | undefined
    const draw = () => {
      if (!element.clientWidth || !element.clientHeight) return
      try {
        if (plot && narrow === (element.clientWidth < 420)) {
          plot.resize()
          return
        }
        narrow = element.clientWidth < 420
        const result = plotOptions(chart, rows, settings, element.clientWidth)
        if ('error' in result) {
          setError(result.error)
          return
        }
        plot ??= init(element, undefined, { renderer: 'canvas' })
        plot.resize()
        plot.setOption(result.option, true)
        instance?.(plot)
        setError(undefined)
      } catch {
        setError('missing')
      }
    }
    draw()
    const observer = new ResizeObserver(draw)
    observer.observe(element)
    return () => {
      observer.disconnect()
      plot?.dispose()
      instance?.(null)
    }
  }, [chart, rows, settings, appearance, instance])
  return <div className="plot">
    <div className="plot-canvas" ref={container} role="img" aria-label={chart.title} />
    {error && <div className="placeholder" role="status">{t(error)}</div>}
  </div>
}
