import { readFileSync } from 'node:fs'

/** Loads the repository-owned renderer without starting a plugin or MCP server. */
export function readRendererHtml() {
  return readFileSync(new URL('../dist/renderer.html', import.meta.url), 'utf8')
}
