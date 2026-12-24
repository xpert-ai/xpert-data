import { PublicCatalog } from './public-catalog'
import * as React from 'react'
import { createRoot } from 'react-dom/client'
import { installArtifactDocumentFramePolicy } from '@xpert-ai/plugin-sdk/artifact-document'
import { RemoteI18nProvider } from '@xpert-ai/plugin-shadcn-ui/i18n'
import { LibraryApp } from './library-app'
import { EvidenceApp } from './evidence-app'
import { i18n } from './i18n'
import './style.css'

installArtifactDocumentFramePolicy(document)
const page = window.__DASHBOARD_PAGE__
if (!page || page === 'personal') throw new Error('DASHBOARD_LIBRARY_PAGE_REQUIRED')
createRoot(document.getElementById('root')!).render(
  <RemoteI18nProvider i18n={i18n}>
    {window.__DASHBOARD_READ_ONLY__ ? <PublicCatalog templates={page === 'templates'}/> : page === 'evidence' ? <EvidenceApp/> : <LibraryApp page={page}/>}
  </RemoteI18nProvider>
)
