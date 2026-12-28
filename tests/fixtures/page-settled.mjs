/** Resolves after the last action is drawn and every started motion has ended. Runs in the page. */
export async function settlePage() {
  const frame = () => new Promise(resolve => requestAnimationFrame(() => resolve()))
  await frame(); await frame()
  // A loading spinner never ends and a paused motion does not continue on its own.
  await Promise.allSettled(document.getAnimations()
    .filter(motion => motion.playState === 'running' && motion.effect?.getComputedTiming().endTime !== Infinity)
    .map(motion => motion.finished))
  await frame()
}

/** The same wait as an expression for a browser driven from a test. */
export const pageSettled = `(${settlePage})()`
