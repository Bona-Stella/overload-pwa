// Module-local substitute for the two synchronous storage users in the record preview.
// Do not patch window or route any other fixture's preferences into the guide.
const values = new Map<string, string>()
const isolated = new URLSearchParams(location.search).get('fixture') === 'spotlight-records'
export function recordStorage() {
  return isolated ? {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  } : window.localStorage
}
