import styles from './ProgressSegments.module.css'

export function ProgressSegments({ count, filled, extensionFrom, className }: {
  count: number; filled: number; extensionFrom?: number; className?: string
}) {
  return <div className={className ? `${styles.segments} ${className}` : styles.segments} aria-hidden="true">
    {Array.from({ length: count }, (_, index) => <span key={index} data-filled={index < filled || undefined}
      data-extension={extensionFrom !== undefined && index >= extensionFrom || undefined} />)}
  </div>
}
