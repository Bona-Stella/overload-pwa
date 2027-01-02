import { lineIcons } from './definition.ts'
import type { IconDefinition } from './definition.ts'
import { chevronRightPath, chevronDownPath, shieldPath, phonePath, equipmentWeightPath, logoutPath } from './common.tsx'
import { settingsGearPath } from './navigation.tsx'
import { accountIcons } from './account.tsx'

export const restBandDelete = { path: "M5 7h14M9 7V4h6v3m2 0-1 13H8L7 7m3 4v5m4-5v5", width: 16, strokeWidth: 1.6, lineCap: "round", lineJoin: "round" } satisfies IconDefinition

export const restBandInfo = { path: () => <><circle cx="12" cy="12" r="9" /><path d="M12 11v5m0-8h.01" /></>, width: 14, strokeWidth: 1.6, lineCap: "round" } satisfies IconDefinition

export const settingsIcons = { ...lineIcons({
  forward: chevronRightPath,
  externalLink: "M5 19 19 5M6 5h13v13",
  globe: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM3 12h18M12 3c-5 5-5 13 0 18 5-5 5-13 0-18Z",
  down: chevronDownPath,
  shield: shieldPath,
  devices: "M10 17H3V5h14v3M7 21h3m3-3h6m-6-7h8v10h-8z",
  timer: "M9 2h6m-3 8v4m8-10-2 2M20 14a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z",
  bell: "M10 21h4M6 9a6 6 0 0 1 12 0v4l2 4H4l2-4V9ZM2 9a10 10 0 0 1 3-6m17 6a10 10 0 0 0-3-6",
  weight: equipmentWeightPath,
  megaphone: "M3 10v4a1 1 0 0 0 1 1h5l10 4V5L9 9H4a1 1 0 0 0-1 1Zm6 5 2 5H8l-2-5m15-4v2",
  manufacturer: settingsGearPath,
  sliders: "M4 6h7m4 0h5m-9-2v4m-7 4h3m4 0h9m-9-2v4m-7 4h11m4 0h1m-5-2v4",
  upload: "M12 15V3m-4 4 4-4 4 4M5 16v4h14v-4",
  download: "M12 3v12m-4-4 4 4 4-4M5 16v4h14v-4",
  folder: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z",
  jsonFile: "M6 3h8l4 4v14H6zM14 3v5h4M11 11c-1 0-1 1-1 2s-1 1-1 1 1 0 1 1 0 2 1 2m2-6c1 0 1 1 1 2s1 1 1 1-1 0-1 1 0 2-1 2",
  phone: phonePath,
  support: "M5 13v-2a7 7 0 0 1 14 0v2M5 12H4v5h4v-5zm14 0h1v5h-4v-5zm1 5v1a3 3 0 0 1-3 3h-4",
  bug: "M8 7 6 4m10 3 2-3M9 8a3 3 0 0 1 6 0M7 13H4m16 0h-3M8 10 5 8m11 2 3-2M8 17l-3 2m11-2 3 2M7 12a5 5 0 0 1 10 0v4a5 5 0 0 1-10 0zM12 12v9",
  lightbulb: "M9 18h6m-5 4h4M9 15a6 6 0 1 1 6 0v3H9z",
  messageCircle: "M21 11.5a9 9 0 0 1-9 9 9 9 0 0 1-4.1-1L3 21l1.5-4.9a9 9 0 1 1 16.5-4.6Z",
  copy: "M7 16H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v2M10 8h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2Z",
  book: "M12 6C9 4 6 4 3 5v14c3-1 6-1 9 1m0-14c3-2 6-2 9-1v14c-3-1-6-1-9 1m0-14v14",
  reset: "M4 11a8 8 0 1 1 2 7M4 5v6h6",
  withdraw: "M14 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM3 21v-2a4 4 0 0 1 4-4h6m4 1 4 4m0-4-4 4",
  logout: logoutPath,
}, { width: 18, strokeWidth: 1.65, lineCap: 'round', lineJoin: 'round' }),
  email: accountIcons.email,
  info: accountIcons.info,
}
