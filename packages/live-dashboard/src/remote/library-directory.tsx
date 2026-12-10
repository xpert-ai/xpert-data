import * as React from 'react'
import { Badge, Button, ChevronRight, Sparkles } from '@xpert-ai/plugin-shadcn-ui'
import { directoryPageSchema, type DirectoryQuery, type DirectoryItem } from '../lib/library/directory-contract'
import { libraryAction } from './library-gateway'
import { catalogImages } from './library-catalog-images'
import { exploreCovers } from './explore-covers'
import { categoryKeys } from './library-catalog'
import { ResourceImage as ResourceAssetImage } from './resource-image'
import type { messages } from './i18n'
import { useLibraryRead } from './library-context'

type T = ReturnType<typeof messages>
const builtinCovers: Record<string, string> = { ...catalogImages, ...exploreCovers }
export function useDirectory(query: DirectoryQuery, revision: number) {
  const { data: page, ...state } = useLibraryRead(JSON.stringify([query, revision]), () => libraryAction('resource-directory', query, directoryPageSchema))
  return { ...state, page }
}
export function ResourceImage({ item }: { item: DirectoryItem }) {
  // A built-in action prepares the current bundle, even when an older private version exists.
  const currentBundle = ['analysis-template', 'visual-theme', 'component'].includes(item.kind) && item.builtinKey && item.coverKey
  // Older directory responses identify the same catalog previews by their former SVG filenames.
  const coverKey = item.coverKey?.replace(/\.svg$/, '.png')
  return <ResourceAssetImage item={currentBundle ? { ...item, coverAssetId: undefined } : item} fallbackSrc={coverKey ? builtinCovers[coverKey] : undefined}/>
}
export function DirectoryGallery({ items, t, busy, canEdit, inserted, onOpen, onUse, showcase = false }: { items: DirectoryItem[]; t: T; busy: boolean; canEdit: boolean; showcase?: boolean;
  inserted: Set<string>; onOpen(item: DirectoryItem): void; onUse(item: DirectoryItem): void }) {
  return <div className={items[0]?.kind === 'example-task' ? 'explore-task-grid' : items[0]?.kind === 'component' ? 'catalog-component-grid' : 'template-grid'}>
    {items.map(item => {
      const task = item.kind === 'example-task', used = inserted.has(item.id)
      if (showcase && task) {
        const ready = !!item.builtinKey || (item.state === 'released' && !!item.releaseId)
        const action = used ? t.exploreInserted : ready ? t.exploreStartTask : t.exploreTaskSetup
        return <article key={item.id} className="explore-example relative min-w-0" data-catalog-entry={item.id}>
          <button type="button" className="explore-example-open" onClick={() => onOpen(item)} aria-label={`${t.libraryPreview} · ${item.title}`}/>
          <div className="explore-example-cover relative overflow-hidden rounded-2xl border border-border">
            <ResourceImage item={item}/><div className="explore-example-shade absolute inset-0" aria-hidden="true"/>
            <div className="explore-example-shortcut absolute inset-0 flex items-center justify-center p-3"><Button size="lg" className="rounded-full" disabled={ready && (busy || !canEdit || used)} onClick={() => ready ? onUse(item) : onOpen(item)} aria-label={`${action} · ${item.title}`}><Sparkles aria-hidden="true"/>{action}</Button></div>
          </div>
          <h2 className="mt-4 text-base font-semibold leading-snug">{item.title}</h2>
          <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted-foreground" title={item.description}>{item.description}</p>
        </article>
      }
      if (item.kind === 'analysis-template' || item.kind === 'visual-theme' || item.kind === 'component') {
        const theme = item.kind === 'visual-theme', component = item.kind === 'component'
        const ready = !!item.builtinKey || !!item.releaseId
        const action = used ? t.exploreInserted : theme ? t.themeUse : component ? t.componentUse : t.templateUse
        const categories = (theme || component) && item.features.length ? item.features : item.categories.map(value => t[categoryKeys[value as keyof typeof categoryKeys]] ?? value)
        return <article key={item.id} className="template-card min-w-0" data-catalog-entry={item.id}>
          <div className="template-card-cover relative overflow-hidden rounded-2xl border border-border">
            <ResourceImage item={item}/>
            <div className="template-card-footer absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-between gap-3 border-t border-border bg-background p-4">
              <div className="min-w-0 flex-1 space-y-2"><div className="flex flex-wrap gap-2"><Badge variant="secondary">{theme ? t.libThemes : component ? t.libComponents : t.libAnalysis}</Badge><Badge variant="outline">{item.builtinKey ? t.templateBuiltin : item.state === 'released' ? t.v2Installed : t.shellPlanned}</Badge></div>
                {!!categories.length && <p className="truncate text-xs text-muted-foreground" title={categories.join(' · ')}>{categories.join(' · ')}</p>}
              </div>
              <Button disabled={!ready || busy || !canEdit || used} onClick={() => onUse(item)} aria-label={`${action} · ${item.title}`}>{action}</Button>
            </div>
          </div>
          <h2 className="mt-4 text-base font-semibold leading-snug">{item.title}</h2>
        </article>
      }
      const badge = item.state === 'released' ? t.v2Installed : item.state === 'planned' ? t.shellPlanned : t.v2NotInstalled
      const preview = <div className="relative overflow-hidden rounded-xl"><ResourceImage item={item}/>
        {task && item.state === 'released' && <div className="absolute inset-0 flex items-center justify-center"><Button disabled={busy || !canEdit || used} onClick={() => onUse(item)} aria-label={`${t.exploreUse} · ${item.title}`}><span className="absolute inset-0" aria-hidden="true"/><Sparkles aria-hidden="true"/>{used ? t.exploreInserted : t.exploreUse}</Button></div>}
        <div className="absolute bottom-0 right-0 flex flex-wrap gap-2 p-2"><Button size="sm" variant="secondary" onClick={() => onOpen(item)} aria-label={`${t.libraryPreview} · ${item.title}`}>{t.libraryPreview}<ChevronRight aria-hidden="true"/></Button></div></div>
      return <article key={item.id} className="min-w-0" data-catalog-entry={item.id}>
          {preview}<div className="mt-4 flex items-start justify-between gap-3"><h2 className="text-base font-semibold leading-snug">{item.title}</h2><Badge variant="outline">{badge}</Badge></div>
          <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted-foreground" title={item.description}>{item.description}</p>
          {task && <><p className="mt-3 text-xs text-muted-foreground">{item.dataMode === 'demo' ? t.exploreDemoData : item.dataMode === 'web' ? t.exploreWebData : item.dataMode === 'external' ? t.exploreExternalData : ''}{item.requirements.length ? ` · ${item.requirements.join(' / ')}` : ''}</p>
            <Button className="mt-3" variant="ghost" disabled={busy || !canEdit || item.state !== 'released' || used} onClick={() => onUse(item)}><Sparkles aria-hidden="true"/>{used ? t.exploreInserted : t.exploreUse}</Button></>}
        </article>
    })}
  </div>
}
