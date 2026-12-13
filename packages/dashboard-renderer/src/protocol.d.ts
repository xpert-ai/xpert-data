// The standard v1 snapshot has no provider credentials, queries or writable bindings.
export type Value = string | number | boolean | null
export type Row = Record<string, Value>
export interface Field { field: string; label: string; unit?: string }
export type ChartType = 'bar' | 'line' | 'area' | 'pie' | 'scatter'
export interface Chart {
  id: string
  title: string
  dataset: string
  type: ChartType
  encodings: { x: Field; y: Field; color?: Field }
}
export interface DataTable { id: string; title: string; dataset: string; columns: Field[] }
export interface DashboardPlacement { id: string; x: number; y: number; w: number; h: number }
export interface DashboardPayload {
  ok: true
  widget_type: 'artifact'
  surface: 'dashboard'
  sources: unknown[]
  manifest: {
    version: 1
    surface: 'dashboard'
    title: string
    cards: unknown[]
    filters: unknown[]
    sources: unknown[]
    layout?: DashboardPlacement[]
    charts: Chart[]
    tables: DataTable[]
    blocks: ({id: string; type: 'chart'; chartId: string} | {id: string; type: 'table'; tableId: string})[]
  }
  snapshot: {version: 1; generatedAt: string; status: 'partial' | 'ready'; datasets: Record<string, Row[]>}
}
