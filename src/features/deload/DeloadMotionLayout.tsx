import { motion, useReducedMotion } from 'motion/react-sync'
import type { FoldItemProps } from './DeloadAnalysisSettings.tsx'

export function MotionFoldItem(props: FoldItemProps) {
  const reduced = useReducedMotion()
  const layout = props['data-fold-item'] === 'surface' ? true : 'position'
  return <motion.div {...props} layout={layout} layoutDependency={props['data-fold-key']}
    transition={{ layout: { duration: reduced ? 0 : 0.19, ease: [0.25, 0.1, 0.25, 1] } }} />
}
