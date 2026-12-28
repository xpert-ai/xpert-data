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
const readOnly = window.__DASHBOARD_READ_ONLY__ === true
createRoot(document.getElementById('root')!).render(
  <RemoteI18nProvider i18n={i18n}>
    {page === 'evidence' ? <EvidenceApp/> : <LibraryApp page={page} readOnly={readOnly}/>}
  </RemoteI18nProvider>
)
