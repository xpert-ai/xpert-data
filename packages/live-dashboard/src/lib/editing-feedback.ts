import { dashboardMessages } from './i18n'
import { RequestContext } from '@xpert-ai/plugin-sdk'
import { z } from 'zod/v3'

const languageConfig = z.object({ configurable: z.object({ language: z.string().optional() }).optional() })

/** Missing selection is a normal interaction outcome; no Artifact operation is attempted. */
export function dashboardSelectionRequired(config: unknown) {
  const parsed = languageConfig.safeParse(config)
  const language = (parsed.success ? parsed.data.configurable?.language : undefined) ?? RequestContext.getLanguageCode()
  return { status: 'selection_required' as const, message: dashboardMessages(language)['feedback.select'] }
}
