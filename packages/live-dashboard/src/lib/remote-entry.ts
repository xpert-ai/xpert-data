import { dashboardMessages } from './i18n'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { renderRemoteReactIframeHtml, RequestContext } from '@xpert-ai/plugin-sdk'

export async function dashboardRemoteEntry(readOnly = false, page?: 'explore' | 'templates' | 'data' | 'evidence' | 'personal', singleDashboard = false) {
  // The catalog embeds preview images. Keep those bytes out of every document and presentation.
  const bundle = page && page !== 'personal' ? 'app' : readOnly || singleDashboard || page === 'personal' ? 'document' : 'asset'
  const [appScript, appCss, renderer] = await Promise.all([readFile(join(__dirname, '../remote', bundle + '.js'), 'utf8'), readFile(join(__dirname, '../remote', bundle + '.css'), 'utf8'), (bundle === 'document' || page === 'personal') ? readFile(join(__dirname, '../remote/renderer.html'), 'utf8') : Promise.resolve('')])
  return { html: renderRemoteReactIframeHtml({ title: dashboardMessages(RequestContext.getLanguageCode())['capability.label'], reactUmd: '', reactDomUmd: '',
    appScript: `window.__DASHBOARD_SINGLE__=${singleDashboard};window.__DASHBOARD_PAGE__=${JSON.stringify(page ?? null)};window.__DASHBOARD_READ_ONLY__=${readOnly};window.__ANALYTICS_RENDERER_HTML__=${JSON.stringify(renderer).replace(/</g, '\\u003c')};\n${appScript}`, appCss }),
    contentType: 'text/html; charset=utf-8' as const }
}
