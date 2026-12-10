import { BadRequestException } from '@nestjs/common'
import type { AnalysisTemplate } from './execution-resolution'

export function templateParameters(template: AnalysisTemplate, supplied: Record<string, string | number | boolean | null>) {
  const parameters: typeof supplied = {}
  for (const key of Object.keys(supplied)) if (!template.content.parameters.some(parameter => parameter.key === key)) throw new BadRequestException('LIBRARY_PARAMETER_UNKNOWN')
  for (const parameter of template.content.parameters) {
    const value = Object.hasOwn(supplied, parameter.key) ? supplied[parameter.key] : parameter.defaultValue
    if (value !== null && (parameter.type === 'number' ? typeof value !== 'number' || !Number.isFinite(value)
      : parameter.type === 'boolean' ? typeof value !== 'boolean' : typeof value !== 'string') || parameter.allowedValues && !parameter.allowedValues.includes(value)) throw new BadRequestException('LIBRARY_PARAMETER_INVALID')
    if (parameter.type === 'date' && value !== null) {
      const date = typeof value === 'string' ? new Date(`${value}T00:00:00Z`) : new Date(NaN)
      if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) throw new BadRequestException('LIBRARY_PARAMETER_INVALID')
    }
    parameters[parameter.key] = value
  }
  if (template.content.presentation.type === 'standard' && template.content.parameters.length) throw new BadRequestException('LIBRARY_STANDARD_PARAMETERS_UNSUPPORTED')
  return parameters
}
