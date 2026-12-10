import { z } from 'zod/v3'
import welcome from '../../skills/live-dashboard/examples/welcome.json'
import recipes from '../../skills/live-dashboard/examples/verification.json'

export const starterExamples = welcome.flatMap(entry => entry.starter ? [entry.starter] : [])

/** Only bundled verification plans can identify a guided draft. */
export function exampleRecipe(example?: { id: string; version: number } | null) {
  return recipes.find(recipe => recipe.id === example?.id && recipe.version === example.version)
}

export const exampleReferenceSchema = z.object({
  id: z.enum(recipes.map(recipe => recipe.id) as [string, ...string[]]),
  version: z.number().int().positive()
}).strict().refine(example => Boolean(exampleRecipe(example)), 'Unknown example version')
