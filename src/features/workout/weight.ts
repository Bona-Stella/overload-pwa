import { decimal } from '../workout-online/validation.ts'

export function halfWeight(value: string): string | null {
  if (!decimal(value)) return null
  const [whole, fraction = ''] = value.split('.')
  const digits = (BigInt(whole + fraction) * 5n).toString().padStart(fraction.length + 2, '0')
  const point = digits.length - fraction.length - 1
  return `${digits.slice(0, point)}.${digits.slice(point)}`.replace(/\.?0+$/, '')
}
