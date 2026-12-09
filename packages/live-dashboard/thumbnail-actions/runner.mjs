import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { renderThumbnail } from './render.mjs'

const argument = key => { const i = process.argv.indexOf(key); if (i < 0 || !process.argv[i + 1]) throw Error('Missing runtime argument'); return process.argv[i + 1] }
const requestPath = argument('--request'), output = argument('--output'), root = dirname(fileURLToPath(import.meta.url))
const input = JSON.parse(await readFile(join(dirname(requestPath), 'document.json'), 'utf8'))
const browser = await chromium.launch({ headless: true, args: ['--disable-dev-shm-usage'] })
try {
  const image = await renderThumbnail(input, browser, join(root, 'host.js'), await readFile(join(root, 'renderer.html'), 'utf8'))
  await mkdir(output, { recursive: true })
  await writeFile(join(output, 'preview.jpg'), image)
} finally { await browser.close() }
