import * as React from 'react'
import { Database, Button, RefreshCw } from '@xpert-ai/plugin-shadcn-ui'
import type { z } from 'zod/v3'
import { dataConnectionsSchema, databaseTypesSchema } from '../lib/data-source.schema'
import { libraryAction, databaseConnectionTypes } from './library-gateway'
import { DataCreateCard } from './data-create-wizard'
import type { messages } from './i18n'

export function DataConnectionSetup({ t, canManage, onCreate, onConnection }: {
  t: ReturnType<typeof messages>; canManage: boolean; onCreate(typeId: string): Promise<void>; onConnection(connection: z.infer<typeof dataConnectionsSchema>[number]): void
}) {
  const [types, setTypes] = React.useState<z.infer<typeof databaseTypesSchema>>([])
  const [connections, setConnections] = React.useState<z.infer<typeof dataConnectionsSchema>>([])
  const [loading, setLoading] = React.useState(true), [busy, setBusy] = React.useState(false), [error, setError] = React.useState(''), [revision, setRevision] = React.useState(0)
  const alive = React.useRef(true), pending = React.useRef(false)
  React.useEffect(() => {
    alive.current = true; let current = true
    setLoading(true); setError('')
    void Promise.all([canManage ? databaseConnectionTypes() : Promise.resolve([]), libraryAction('data-connections', {}, dataConnectionsSchema)]).then(([types, connections]) => {
      if (current) { setTypes(types); setConnections(connections.filter(item => item.providerId !== 'file.table')) }
    }).catch(error => { if (current) setError(error.message) }).finally(() => { if (current) setLoading(false) })
    return () => { current = false; alive.current = false }
  }, [canManage, revision])
  async function create(id: string) {
    if (pending.current) return
    pending.current = true; setBusy(true); setError('')
    try { await onCreate(id) } catch(error) { if (alive.current) setError(error instanceof Error ? error.message : t.error) }
    finally { pending.current = false; if (alive.current) setBusy(false) }
  }
  return <div className="data-create-wizard" aria-busy={loading || busy}>
    <header className="data-create-heading"><Database className="size-6 text-muted-foreground" aria-hidden="true"/><div><h2 className="text-base font-semibold">{t.dataNewConnection}</h2><p className="mt-1 text-sm text-muted-foreground">{t.dataChooseDatabaseType}</p></div></header>
    <div className="space-y-6 p-5">
      {error && <div role="alert" className="flex items-center justify-between gap-3 text-sm text-destructive"><p>{error}</p><Button variant="ghost" onClick={() => setRevision(value => value + 1)}><RefreshCw/>{t.refresh}</Button></div>}
      {loading ? <p role="status" className="text-sm text-muted-foreground">{t.libWorking}</p> : <>
        {types.length > 0 && <section className="space-y-3"><div className="flex items-center justify-between text-sm text-muted-foreground"><h3>{t.dataDatabaseTypes}</h3><span>{t.dataTypeCount.replace('{count}', String(types.length))}</span></div><div className="data-create-grid">{types.map(type => <DataCreateCard key={type.id} icon={Database} title={type.name} description={t.dataDatabaseTypeHint.replace('{name}', type.name)} disabled={busy} onClick={() => void create(type.id)}/>)}</div></section>}
        {connections.length > 0 && <section className="space-y-3"><h3 className="text-sm text-muted-foreground">{t.dataAuthorizedConnections}</h3><div className="data-create-grid">{connections.map(connection => <DataCreateCard key={`${connection.providerId}:${connection.connectionKey}`} icon={Database} title={connection.name} description={t.dataAuthorizedConnectionHint} disabled={busy} onClick={() => onConnection(connection)}/>)}</div></section>}
        {!canManage && <p className="text-sm text-muted-foreground">{t.dataDatabaseReadOnly}</p>}
        {canManage && !types.length && !error && <p className="text-sm text-muted-foreground">{t.dataNoDatabaseTypes}</p>}
      </>}
    </div>
  </div>
}
