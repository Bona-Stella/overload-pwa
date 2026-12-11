const query = new URLSearchParams(location.search)
window.loadFrozenCardio = () => import('./check-frozen-cardio.mjs')
if (query.has('indexeddb')) {
  document.title = 'IndexedDB test'
  window.loadBoundaryModules = () => Promise.all([
    import('../../src/features/workout-online/storage.ts'),
    import('../../src/features/workout-local/offline-access.ts'),
    import('../../src/features/workout-local/model.ts'),
    import('../../src/features/workout-online/workout-generation.ts'),
    import('./workout-online-data.mjs'),
  ])
} else if (query.has('access')) {
  void import('./workout-access-ui.jsx')
} else if (query.get('surface') === 'cardio') {
  void import('./cardio-surface-ui.jsx')
} else {
  void import('./workspace-boundary.jsx')
}
