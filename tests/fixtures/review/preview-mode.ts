/** A catalog situation shows only the product screen, so preview controls and simulated waits behave differently. */
export const framed = typeof location === 'object' && new URLSearchParams(location.search).has('frame')

/** Reads a known value from the preview address and ignores anything else. */
export function previewOption<T extends string>(name: string, options: Readonly<Record<T, unknown>>, fallback: NoInfer<T>): T {
  const value = new URLSearchParams(location.search).get(name)
  return value !== null && Object.hasOwn(options, value) ? value as T : fallback
}
