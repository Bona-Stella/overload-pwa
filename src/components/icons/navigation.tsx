import { lineIcons } from './definition.ts'

export const settingsGearPath = "M9.5 3h5l.7 2.6 1.4.8 2.6-.7 2.5 4.3-1.9 1.9v1.6l1.9 1.9-2.5 4.3-2.6-.7-1.4.8-.7 2.2h-5l-.7-2.2-1.4-.8-2.6.7-2.5-4.3 1.9-1.9v-1.6L2.3 10l2.5-4.3 2.6.7 1.4-.8Z M14.6 12.5a2.6 2.6 0 1 0-5.2 0 2.6 2.6 0 1 0 5.2 0Z"

export const navigationIcons = lineIcons({
  home: "m3 10 9-7 9 7v11h-6v-7H9v7H3Z",
  routines: "M8 5h13M8 12h13M8 19h13M3 5h.01M3 12h.01M3 19h.01",
  history: "M3 12a9 9 0 1 0 3-6.7M3 3v5h5M12 7v5l3 2",
  settings: settingsGearPath,
}, { width: 24, strokeWidth: 1.6, lineCap: 'round', lineJoin: 'round' })
