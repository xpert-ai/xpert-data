import * as React from 'react'
import { createRoot } from 'react-dom/client'
import { RemoteI18nProvider } from '@xpert-ai/plugin-shadcn-ui/i18n'
import { installArtifactDocumentFramePolicy } from '@xpert-ai/plugin-sdk/artifact-document'
import { AssetLibraryApp } from './asset-library'
import { i18n } from './i18n'
import './style.css'

installArtifactDocumentFramePolicy(document)
createRoot(document.getElementById('root')!).render(
  <RemoteI18nProvider i18n={i18n}><AssetLibraryApp/></RemoteI18nProvider>
)
