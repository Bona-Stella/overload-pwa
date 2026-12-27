const recordSelector = '[aria-label="실제 완료 기록"]'
const correctionSelector = '[aria-label="수행 정정"]'
const render = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
const require = (condition, message) => { if (!condition) throw Error(message) }
const element = selector => document.querySelector(selector)
const button = label => [...document.querySelectorAll('button')].find(b => b.ariaLabel === label || b.textContent.trim() === label)
const click = async target => {
  require(target && !target.disabled, 'Enabled button expected')
  target.click()
  await render()
}
const select = async (view, scenario) => {
  window.cardioSurface.setView(view)
  window.cardioSurface.setScenario(scenario)
  await render()
}
const near = (actual, expected) => Math.abs(actual - expected) < 0.1

function checkGrid(record, fields, context) {
  const grid = record.getBoundingClientRect()
  const rowGap = parseFloat(getComputedStyle(record).rowGap)
  const dividerColor = fields.length > 1 ? getComputedStyle(fields[1]).borderInlineStartColor : null
  const cells = fields.map(cell => cell.getBoundingClientRect())
  require(near(cells[0].top, grid.top) && near(cells.at(-1).bottom, grid.bottom), `${context} grid height`)
  fields.forEach((field, index) => {
    const cell = cells[index]
    const secondColumn = index % 2 === 1
    const expectedLeft = grid.left + (secondColumn ? grid.width / 2 : 0)
    require(near(cell.left, expectedLeft) && near(cell.width, grid.width / 2), `${context} column ${index}`)
    require(getComputedStyle(field).borderInlineStartWidth === (secondColumn ? '1px' : '0px'), `${context} vertical divider ${index}`)
    if (secondColumn) {
      require(near(cell.top, cells[index - 1].top) && near(cell.bottom, cells[index - 1].bottom), `${context} paired row ${index}`)
    }
    const divider = getComputedStyle(field, '::before')
    if (!secondColumn && index > 0) {
      require(near(cell.top, cells[index - 2].bottom + rowGap) && rowGap === 1, `${context} row gap ${index}`)
      require(divider.borderBlockStartWidth === '1px' && divider.borderBlockStartColor === dividerColor &&
        divider.insetInlineStart === '0px' && divider.insetBlockStart === '-1px' && near(parseFloat(divider.inlineSize), grid.width),
      `${context} full-width horizontal divider ${index}`)
    } else {
      require(divider.content === 'none', `${context} unexpected horizontal divider ${index}`)
    }
  })
}

function checkRecordText(record, fields, context) {
  const bounds = record.getBoundingClientRect()
  const gap = parseFloat(getComputedStyle(record).columnGap)
  let previous
  let countInRow = 0
  require(getComputedStyle(record).flexWrap === 'wrap' && gap >= 24, `${context} record text flow`)
  const checkRowEnd = () => {
    if (countInRow > 1) require(near(previous.right, bounds.right), `${context} text uses the full card width`)
  }
  for (const field of fields) {
    const cell = field.getBoundingClientRect()
    require(getComputedStyle(field).borderInlineStartWidth === '0px' && getComputedStyle(field, '::before').content === 'none', `${context} text divider`)
    if (previous && near(cell.top, previous.top)) {
      require(cell.left - previous.right >= gap - 0.1, `${context} text spacing`)
      countInRow++
    } else {
      checkRowEnd()
      require(near(cell.left, bounds.left), `${context} row starts at the card's left edge`)
      if (previous) require(previous.right + gap + cell.width > bounds.right - 0.1, `${context} unnecessary wrap`)
      countInRow = 1
    }
    previous = cell
  }
  checkRowEnd()
}

export async function checkCardioRecord(width) {
  const time = '실제 활동 시간', distance = '실제 거리', speed = '평균 속도', incline = '실제 경사도'
  const cases = {
    default: [[time, '20:30'], [distance, '3.234567 km'], [speed, '6.1 km/h'], [incline, '—']],
    long: [[time, '24:00:00'], [distance, '499.123456 km'], [speed, '6.1 km/h'], [incline, '—']],
    zero: [[time, '20:30'], [distance, '0.0 km'], [speed, '0.0 km/h'], [incline, '0.0 %']],
    bike: [[time, '20:30'], [distance, '0.0 km'], [speed, '0.0 km/h']],
    outdoor: [[time, '20:30'], [distance, '0.0 km'], [speed, '0.0 km/h']],
    stairs: [[time, '20:30']],
    other: [[time, '20:30']],
    rounded: [[time, '0:01'], [distance, '0.002222 km'], [speed, '8.0 km/h'], [incline, '0.0 %']],
  }
  let checked = 0
  for (const view of ['completed', 'summary', 'detail']) {
    for (const [scenario, expected] of Object.entries(cases)) {
      await select(view, scenario)
      const context = `${view} ${scenario} ${width}px`
      const record = element(recordSelector)
      const fields = [...record.children]
      const actual = fields.map(cell => [cell.querySelector('dt').firstChild.textContent, cell.querySelector('dd').textContent])
      require(JSON.stringify(actual) === JSON.stringify(expected), `${context} ${JSON.stringify(actual)}`)
      const completed = view === 'completed'
      if (completed) checkGrid(record, fields, context)
      else checkRecordText(record, fields, context)
      require(!record.querySelector('dd + dd'), `${context} distance source`)
      require(record.querySelectorAll('[aria-label="미입력"]').length === expected.filter(([, value]) => value === '—').length, `${context} missing values`)
      require(!/자동 기록|자동으로 잰 시간/.test(record.textContent), `${context} automatic time outside editor`)
      require(innerWidth === width && document.documentElement.scrollWidth === document.documentElement.clientWidth, `${context} page overflow`)
      const corrected = scenario !== 'rounded'
      const timeValue = fields[0].querySelector('dd span')
      require((getComputedStyle(timeValue).color === 'rgb(214, 188, 101)') === corrected, `${context} time highlight`)
      const tag = fields[0].querySelector('dt [data-kind="corrected"]')
      require((tag?.textContent ?? null) === (completed && corrected ? '(수정됨)' : null), `${context} time tag`)
      const goalValue = completed && record.parentElement.parentElement.querySelector('dl dd')
      for (const cell of fields) {
        const valueNode = cell.querySelector('dd')
        const labelNode = cell.querySelector('dt')
        const label = labelNode.getBoundingClientRect()
        const value = valueNode.getBoundingClientRect()
        const { left, right } = cell.getBoundingClientRect()
        for (const content of [labelNode, ...cell.querySelectorAll('dd')]) {
          require(content.scrollWidth <= content.clientWidth, `${context} text overflow`)
        }
        require(right <= width && left >= 0 && label.right <= right && value.right <= right, `${context} cell overflow`)
        const sameLine = label.left < value.left && label.top < value.bottom && value.top < label.bottom
        if (completed) {
          require(value.top > label.bottom && getComputedStyle(labelNode).textAlign === 'center' && getComputedStyle(valueNode).textAlign === 'center', `${context} stacked metrics`)
          for (const property of ['fontSize', 'fontWeight', 'marginBlockStart']) {
            require(getComputedStyle(valueNode)[property] === getComputedStyle(goalValue)[property], `${context} goal metric ${property}`)
          }
        } else {
          require(sameLine && getComputedStyle(valueNode).fontSize === '13px', `${context} inline record text`)
        }
      }
      if (!completed && scenario === 'long' && width === 320) {
        // The installed fonts determine whether both groups fit the natural card width.
        // Constrain the card to one complete group to exercise the wrapping rule on every platform.
        const pairWidth = Math.max(...fields.map(field => field.getBoundingClientRect().width))
        record.style.maxWidth = `${Math.ceil(pairWidth) + 2}px`
        await render()
        require(fields[1].getBoundingClientRect().top > fields[0].getBoundingClientRect().top, `${context} long distance should move as a pair`)
        checkRecordText(record, fields, `${context} constrained`)
        for (const field of fields) {
          const label = field.querySelector('dt').getBoundingClientRect()
          const value = field.querySelector('dd').getBoundingClientRect()
          require(label.top < value.bottom && value.top < label.bottom && value.right <= field.getBoundingClientRect().right, `${context} constrained pair`)
        }
        record.style.removeProperty('max-width')
        await render()
      }
      checked++
    }
  }
  return checked
}

export async function checkCardioTimeEditing() {
  const currentTime = () => element(`${recordSelector} dd span`)
  const editTime = label => button('실제 활동 시간 ' + label)
  const restore = () => button('자동 기록으로 복원')
  const original = () => document.body.textContent.match(/자동으로 잰 시간 [\d:]+/)?.[0]
  const warning = 'rgb(214, 188, 101)'
  const checkTime = (value, corrected) => {
    require(currentTime().textContent === value, 'Unexpected activity time')
    require((getComputedStyle(currentTime()).color === warning) === corrected, 'Unexpected activity time color')
    const distance = element(`${recordSelector} > div:nth-child(2) dd span`)
    require(getComputedStyle(distance).color !== warning, 'Calculated distance must keep its normal color')
  }
  const openCorrection = async () => {
    await click(button('운동 기록 메뉴'))
    await click(button('기록 정정'))
    await click(element('[aria-label="유산소 수행"] button[aria-expanded="false"]'))
    require(!original() && !restore(), 'Automatic time visible before time editing')
    await click(editTime('편집'))
  }
  const enterSeconds = async seconds => {
    await click(button('실제 활동 초'))
    await click(button('직접 입력'))
    const input = element('dialog[open]:not(:has(dialog[open])) input')
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, seconds)
    input.dispatchEvent(new Event('input', { bubbles: true }))
    await click(button('확인'))
  }

  await select('review', 'rounded')
  require(!original() && !restore(), 'Automatic time visible in completion review before time editing')
  await click(editTime('수정'))
  require(original() === '자동으로 잰 시간 00:00:01' && !restore(), 'Original 1124 ms must round to 1 second')
  await enterSeconds('2')
  await click(button('시간 적용'))
  require(window.cardioSurface.draft.correctedSeconds === '2' && !original(), 'Completion review manual time')
  const reviewClock = () => element('[class*="timerStatus"]').previousElementSibling.textContent
  require(reviewClock() === '00:00:02', 'Completion review timer should show the applied time')
  require(getComputedStyle(editTime('수정').previousElementSibling.firstElementChild).color === warning, 'Manual review time must be highlighted')
  await click(editTime('수정'))
  await click(restore())
  require(window.cardioSurface.draft.correctedSeconds === null && !original(), 'Completion review restore must clear manual time')
  require(reviewClock() === '00:00:01', 'Completion review timer should show the restored time')
  require(getComputedStyle(editTime('수정').previousElementSibling.firstElementChild).color !== warning, 'Restored review time must keep its normal color')
  require(button('완료 취소 · 일시정지로 돌아가기'), 'Completion cancellation must remain separate')

  await select('detail', 'rounded')
  checkTime('0:01', false)
  await openCorrection()
  await enterSeconds('2')
  checkTime('0:02', true)
  require(element(`${correctionSelector} button[aria-label="실제 거리 수정"]`).previousElementSibling.textContent.includes('0.0 km'), 'Calculated distance stays available in the editor')
  require(element(`${recordSelector} > div:nth-child(2) dd`).textContent === '0.004444 km', 'Distance must reflect 2 confirmed seconds')
  await click(restore())
  checkTime('0:01', false)
  require(!button('변경사항 저장') || button('변경사항 저장').disabled, 'Restoring current automatic time must clear the pending edit')

  await select('detail', 'manual')
  checkTime('0:02', true)
  await openCorrection()
  await click(restore())
  checkTime('0:01', false)
  await click(button('변경사항 저장'))
  const patch = window.cardioSurface.correction
  require(patch.activeMs === 1000 && patch.corrected === false && patch.timerMs === undefined && patch.measurement.distanceSource === 'CALCULATED', 'Explicit restore PATCH must preserve timer and apply the rounded automatic time')

  for (const [scenario, originalTime] of [['short', '00:00:00'], ['over', '24:00:00']]) {
    await select('detail', scenario)
    await openCorrection()
    require(original() === '자동으로 잰 시간 ' + originalTime && restore()?.disabled, `${scenario} must block restoration despite rounding`)
  }
  await select('detail', 'default')
  return true
}
