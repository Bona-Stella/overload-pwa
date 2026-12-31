const demoValues = new Map<string, string>()

/** Everyone shares the public demo account, so its changes last only as long as this page and this login. */
export function deviceValues(demoDeviceId: string | undefined): Pick<Storage, 'getItem' | 'setItem'> {
  if (!demoDeviceId) return localStorage
  const demoKey = (key: string) => `${demoDeviceId}:${key}`
  return { getItem: key => demoValues.get(demoKey(key)) ?? null, setItem: (key, value) => { demoValues.set(demoKey(key), value) } }
}
