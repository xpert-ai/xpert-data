import * as React from 'react'
import { Button, Database, Copy, Upload, ArrowLeft, ChevronRight } from '@xpert-ai/plugin-shadcn-ui'
import type { LibraryData } from '../lib/library.schema'
import type { messages } from './i18n'

type Source = LibraryData['sources'][number]
type T = ReturnType<typeof messages>

export function DataCreateCard({ icon: Icon, title, description, disabled, onClick }: {
  icon: typeof Database; title: string; description: string; disabled?: boolean; onClick(): void
}) {
  return <Button variant="outline" className="data-create-card" disabled={disabled} onClick={onClick} aria-label={title}>
    <span className="data-create-icon"><Icon aria-hidden="true"/></span>
    <span className="min-w-0 flex-1 space-y-1"><span className="block font-semibold">{title}</span><span className="block text-sm font-normal leading-relaxed text-muted-foreground">{description}</span></span>
    <ChevronRight className="shrink-0 text-muted-foreground" aria-hidden="true"/>
  </Button>
}

export function DatasetCreateWizard({ t, data, busy, onSource, onReuse, onConnect, onFile }: {
  t: T; data: LibraryData; busy: boolean; onSource(source: Source): void; onReuse(): void; onConnect(): void; onFile(): void
}) {
  const [chooseSource, setChooseSource] = React.useState(false)
  return <div className="data-create-wizard">
    <header className="data-create-heading">
      {chooseSource ? <Button variant="ghost" size="icon" onClick={() => setChooseSource(false)} aria-label={t.libBack}><ArrowLeft/></Button> : <Database className="size-7 text-muted-foreground" aria-hidden="true"/>}
      <div><h2 className="text-lg font-semibold">{t.libCreateDataset}</h2><p className="mt-1 text-sm text-muted-foreground">{chooseSource ? t.libChooseSource : t.dataDatasetStartHint}</p></div>
    </header>
    <div className="space-y-5 p-5 sm:p-6">
      {chooseSource ? <>
        <div className="data-create-grid">{data.sources.filter(source => source.providers.some(provider => provider.operations.length)).map((source, i) => <DataCreateCard key={i} icon={Database} title={source.name} description={source.source.kind === 'data-source' ? t.libConnection : t.libDefinition} disabled={busy} onClick={() => onSource(source)}/>)}</div>
        {!data.sources.some(source => source.providers.some(provider => provider.operations.length)) && <p className="text-sm text-muted-foreground">{t.libNoSources}</p>}
        <Button variant="outline" disabled={busy} onClick={onConnect}>{t.dataConnect}</Button>
      </> : <div className="data-create-grid">
        <DataCreateCard icon={Upload} title={t.dataFileConnection} description={t.dataFileConnectionHint} disabled={busy} onClick={onFile}/>
        <DataCreateCard icon={Database} title={t.dataDatasetFromSource} description={t.dataDatasetFromSourceHint} disabled={busy} onClick={() => setChooseSource(true)}/>
        <DataCreateCard icon={Copy} title={t.libReuseQuery} description={t.dataDatasetReuseHint} disabled={busy} onClick={onReuse}/>
      </div>}
    </div>
  </div>
}
