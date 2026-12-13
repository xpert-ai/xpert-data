/** Keep the snapshot inert, including data that contains HTML, script terminators or replacement patterns. */
export function rendererHtml(template: string, payload: unknown) {
  const json = JSON.stringify(payload).replace(/</g, '\\u003c').replace(/>/g, '\\u003e')
  return template.replace('</head>', () => `<script type="application/json" id="dashboard-snapshot">${json}</script></head>`)
}
