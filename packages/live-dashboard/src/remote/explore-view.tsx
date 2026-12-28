import * as React from 'react'
import { Button, ArrowLeft, ChevronRight, Folder, Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@xpert-ai/plugin-shadcn-ui'
import type { LibraryData } from '../lib/library.schema'
import type { messages } from './i18n'
import { openLibrary } from './library-gateway'
import { ResourceLibrary, type LibraryParameters } from './resource-library'
import { ReadOnlyExamples } from './read-only-examples'
import insightsArt from '../../assets/explore/insights.svg?raw'
import knowledgeArt from '../../assets/explore/knowledge.svg?raw'
import scheduleArt from '../../assets/explore/schedule.svg?raw'
import extensionsArt from '../../assets/explore/extensions.svg?raw'
type T = ReturnType<typeof messages>
export function ExploreView({ t, data, run, initialAudience, initial = {}, readOnly = false, onQuery }: {
  t: T; data: LibraryData; busy: boolean; error: string; run(work: () => Promise<void>): void;
  initialAudience?: 'mine'|'public'; initial?: LibraryParameters; readOnly?: boolean; onQuery(parameters: LibraryParameters): void
}) {
  const [localSection, setLocalSection] = React.useState<'home'|'insights'|'resources'>(initial.section ?? (initialAudience ? 'resources' : 'home'))
  const section = readOnly ? localSection : (initial.section ?? (initialAudience ? 'resources' : 'home'))
  const [reserved, setReserved] = React.useState<'knowledge'|'schedule'|'extensions'>()
  const go = (next: 'home'|'insights'|'resources') => {
    if (readOnly) { setLocalSection(next); return }
    onQuery({ section: next, catalogPage: 1,
      ...(next === 'resources' ? { catalogKind: 'example-task' as const, catalogAudience: 'mine' as const } : {}) })
  }
  return <div className="explore-recreated mx-auto w-full max-w-6xl px-6 py-8">
    {section === 'home' ? <>
      <header className="mb-10 space-y-3"><h1 className="text-3xl font-semibold tracking-tight">{t.exploreWelcome}</h1><p className="max-w-3xl text-base leading-relaxed text-muted-foreground">{t.exploreWelcomeHint}</p></header>
      <div className="explore-entry-grid">
        <Entry className="explore-entry-insights" kicker={t.exploreInsightsKicker} title={t.exploreInsights} description={t.exploreInsightsHint} art={insightsArt} onClick={() => go('insights')}/>
        <Entry className="explore-entry-knowledge" kicker={t.exploreKnowledgeKicker} title={t.exploreKnowledge} description={t.exploreKnowledgeHint} art={knowledgeArt} onClick={() => readOnly ? setReserved('knowledge') : run(() => openLibrary('data'))}/>
        <Entry className="explore-entry-schedule" kicker={t.exploreScheduleKicker} title={t.exploreSchedule} description={t.exploreScheduleHint} status={t.exploreComingSoon} art={scheduleArt} onClick={() => setReserved('schedule')}/>
        <Entry className="explore-entry-extensions" kicker={t.exploreExtensionsKicker} title={t.exploreExtensions} description={t.exploreExtensionsHint} art={extensionsArt} onClick={() => setReserved('extensions')}/>
      </div>
      <div className="mt-6 flex flex-wrap gap-3"><Button variant="ghost" onClick={() => go('resources')}><Folder/>{t.exploreManage}</Button></div>
    </> : <>
      <Button variant="outline" className="rounded-full" onClick={() => go('home')}><ArrowLeft/>{t.exploreBack}</Button>
      {section === 'insights' ? <header className="explore-insights-header my-10 flex items-center justify-between gap-8">
        <div className="min-w-0 space-y-3"><p className="text-xs tracking-widest text-muted-foreground">{t.exploreInsightsKicker}</p><h1 className="text-4xl font-semibold tracking-tight">{t.exploreInsights}</h1><p className="text-base leading-relaxed text-muted-foreground">{t.exploreInsightsSubtitle}</p></div>
        <span className="explore-heading-art pointer-events-none w-48 shrink-0" aria-hidden="true" dangerouslySetInnerHTML={{ __html: insightsArt }}/>
      </header> : <header className="my-8 space-y-3"><h1 className="text-3xl font-semibold tracking-tight">{t.exploreManage}</h1><p className="text-base text-muted-foreground">{t.catalogHint}</p></header>}
      {readOnly ? <ReadOnlyExamples t={t} templates={section === 'resources'}/> : <ResourceLibrary key={section} t={t} data={data} initialKind="example-task" initialAudience={initialAudience} initial={initial} onQuery={next => onQuery({ ...next, section })} embedded showcase={section === 'insights'}/>}
    </>}
    <Dialog open={!!reserved} onOpenChange={open => { if (!open) setReserved(undefined) }}><DialogContent><DialogHeader><DialogTitle>{reserved === 'knowledge' ? t.exploreKnowledge : reserved === 'schedule' ? t.exploreSchedule : t.exploreExtensions}</DialogTitle><DialogDescription>{reserved === 'knowledge' ? t.v2ReadOnly : reserved === 'schedule' ? t.exploreScheduleReserved : t.exploreExtensionsReserved}</DialogDescription></DialogHeader><DialogFooter><Button variant="outline" onClick={() => setReserved(undefined)}>{t.cancel}</Button></DialogFooter></DialogContent></Dialog>
  </div>
}
function Entry({className,kicker,title,description,status,art,onClick}:{className:string;kicker:string;title:string;description:string;status?:string;art:string;onClick():void}){
  return <article className={`explore-entry relative flex min-w-0 flex-col rounded-2xl bg-muted p-6 ${className}`}>
    <button type="button" className="explore-entry-action" onClick={onClick} aria-label={title}/>
    <div className="space-y-3"><div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground"><p className="tracking-widest">{kicker}</p>{status && <span>{status}</span>}</div><div className="flex items-center justify-between gap-3"><h2 className="text-xl font-semibold">{title}</h2><span className="pointer-events-none flex size-8 shrink-0 items-center justify-center" aria-hidden="true"><ChevronRight className="explore-entry-arrow size-4"/></span></div><p className="text-sm leading-relaxed text-muted-foreground">{description}</p></div>
    {/* Artwork is trusted, bundled SVG; inline groups allow scoped hover animation. */}
    <span aria-hidden="true" className="explore-entry-art pointer-events-none mt-auto self-end" dangerouslySetInnerHTML={{ __html: art }}/>
  </article>
}
