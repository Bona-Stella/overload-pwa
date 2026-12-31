import { arrowRight, chevronLeft, chevronRight } from './common.tsx'
import { lineIcons } from './definition.ts'
import { searchClear } from './controls.tsx'

const question = 'M6.8 8a5.2 5.2 0 1 1 8 4.4Q12 14 12 16m0 4h.01'
export const glyphIcons = {
  ...lineIcons({
    check: 'M3.5 12.5 9 18 20.5 6',
    partial: 'M12 3.5 22 20H2Z',
    help: question,
    previous: chevronLeft.path,
    next: chevronRight.path,
    close: searchClear.path,
    up: 'M12 21V3m-7 7 7-7 7 7',
    down: 'M12 3v18m-7-7 7 7 7-7',
    diagonal: 'M5 19 19 5M6 5h13v13',
    add: 'M4 12h16M12 4v16',
    subtract: 'M4 12h16',
    rest: 'M6 12h12',
  }, { lineCap: 'round', lineJoin: 'round', strokeWidth: 2.6 }),
  ...lineIcons({
    more: 'M4 12h.01M12 12h.01M20 12h.01',
    moreVertical: 'M12 4h.01M12 12h.01M12 20h.01',
    dot: 'M12 12h.01',
  }, { lineCap: 'round', strokeWidth: 4 }),
  star: { path: 'M12 2l3 6.5 7 1-5 5 1.2 7L12 18l-6.2 3.5L7 14.5l-5-5 7-1Z', strokeWidth: 0 },
  forward: arrowRight,
  guide: { path: 'M1 4h22L12 21Z', strokeWidth: 0 },
}
