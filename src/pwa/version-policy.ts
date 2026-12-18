declare const __OVERLOAD_APP_VERSION__: string

export const appVersion = typeof __OVERLOAD_APP_VERSION__ === 'string' ? __OVERLOAD_APP_VERSION__ : undefined
export const appRecoveryPath = '/app-recovery.html'

const format = /^(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)(?![\s\S])/
export function isAppVersion(value: unknown): value is string {
  return typeof value === 'string' && format.test(value)
}

export function compareVersions(a: string, b: string): number {
  if (!isAppVersion(a) || !isAppVersion(b)) throw new Error('Invalid app version')
  const right = b.split('.'), left = a.split('.')
  for (let index = 0; index < left.length; index++) {
    const difference = BigInt(left[index]) - BigInt(right[index])
    if (difference !== 0n) return difference < 0n ? -1 : 1
  }
  return 0
}

export type VersionPolicy = { latestVersion: string; minimumSupportedVersion: string }
export type UpdateKind = 'required' | 'optional' | 'current'

export function readVersionPolicy(value: unknown): VersionPolicy {
  const policy = value as Partial<VersionPolicy> | null
  if (!isAppVersion(policy?.latestVersion) || !isAppVersion(policy?.minimumSupportedVersion)
    || compareVersions(policy.minimumSupportedVersion, policy.latestVersion) > 0) throw new Error('Invalid version policy')
  return { latestVersion: policy.latestVersion, minimumSupportedVersion: policy.minimumSupportedVersion }
}

export function updateKind(current: string, policy: VersionPolicy): UpdateKind {
  if (compareVersions(current, policy.minimumSupportedVersion) < 0) return 'required'
  return compareVersions(current, policy.latestVersion) < 0 ? 'optional' : 'current'
}
