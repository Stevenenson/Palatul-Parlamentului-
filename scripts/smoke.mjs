// Teste rapide pe site-ul construit: scena pornește, scroll-ul mută turul,
// oprirea se așază singură, linkurile duc unde spun și consola rămâne curată.
import {
  launchBrowser,
  openTour,
  startSite,
  waitForCamera,
  wheelAndSettle,
} from './lib/site.mjs'

const site = await startSite()
const browser = await launchBrowser()
const results = []

async function check(name, fn) {
  try {
    await fn()
    results.push({ name, ok: true })
  } catch (error) {
    results.push({ name, ok: false, detail: String(error.message ?? error).split('\n')[0] })
  }
}

function expect(condition, message) {
  if (!condition) throw new Error(message)
}

const currentStop = (page) =>
  page.evaluate(() => {
    const items = [...document.querySelectorAll('.stopnav__item')]
    return items.findIndex((item) => item.hasAttribute('aria-current'))
  })

try {
  const { context, page, errors, google } = await openTour(browser, site.url, { width: 1280, height: 800 })
  const anchors = await page.evaluate(() => window.__tour.anchors())
  // The stops, in order: the time journey (Uranus before 1984), today's city (where the page opens), the palace,
  // the archive (the demolitions, the construction, the 1:1 models), the halls, and the map last.
  const sections = await page.evaluate(() => [...document.querySelectorAll('main > section')].map((section) => section.id))
  const PAST = 0
  const TODAY = 1
  const PALACE = 2
  const DEMOLITIONS = sections.indexOf('demolarile')
  const GALLERY = sections.indexOf('galeria-de-onoare')
  const UNIRII = sections.indexOf('sala-unirii')
  const MAP = sections.indexOf('harta')
  expect(MAP === anchors.length - 1 && DEMOLITIONS === PALACE + 1, `the stops are ${sections.join(' ')}`)

  await check('the page opens on today’s city, below the time journey', async () => {
    await waitForCamera(page)
    const state = await page.evaluate(() => ({ y: scrollY, hash: location.hash, era: window.__tour.live.era }))
    expect(Math.abs(state.y - anchors[TODAY]) < 2, `scroll at ${state.y}, today at ${anchors[TODAY]}`)
    expect(state.hash === '', `the address has „${state.hash}”`)
    expect(state.era === 1, `era is ${state.era}`)
    expect((await currentStop(page)) === TODAY, `settled on stop ${await currentStop(page)}`)
  })

  await check('scena 3D desenează', async () => {
    const ok = await page.evaluate(() => {
      const canvas = document.querySelector('.stage canvas')
      return Boolean(canvas && canvas.width > 0 && window.__tour.live.frames > 8)
    })
    expect(ok, 'canvas-ul lipsește sau nu desenează')
  })

  await check('fiecare oprire are secțiune și ancoră distinctă', async () => {
    expect(anchors.length >= 7, `doar ${anchors.length} opriri`)
    for (let i = 1; i < anchors.length; i++) {
      expect(anchors[i] > anchors[i - 1], `ancora ${i} nu e sub ancora ${i - 1}`)
    }
  })

  await check('scroll-ul schimbă oprirea activă', async () => {
    await page.evaluate((y) => window.scrollTo(0, y), anchors[UNIRII])
    await waitForCamera(page)
    expect((await currentStop(page)) === UNIRII, 'oprirea activă nu e Sala Unirii')
    const t = await page.evaluate(() => window.__tour.live.t)
    expect(Math.abs(t - UNIRII) < 0.01, `camera e la t=${t}`)
  })

  await check('scroll-ul parțial se așază pe oprirea următoare', async () => {
    await page.evaluate((y) => window.scrollTo(0, y), anchors[GALLERY])
    await waitForCamera(page)
    await page.mouse.move(640, 400)
    await wheelAndSettle(page, (anchors[UNIRII] - anchors[GALLERY]) * 0.3)
    expect((await currentStop(page)) === UNIRII, `s-a așezat pe oprirea ${await currentStop(page)}`)
  })

  await check('un scroll mic revine la oprirea curentă', async () => {
    await wheelAndSettle(page, (anchors[UNIRII + 1] - anchors[UNIRII]) * 0.06)
    expect((await currentStop(page)) === UNIRII, `s-a așezat pe oprirea ${await currentStop(page)}`)
  })

  await check('orașul: macheta se încarcă, iar etichetele se văd doar în prima oprire', async () => {
    await page.evaluate((y) => window.scrollTo(0, y), anchors[TODAY])
    await waitForCamera(page)
    await page.waitForFunction(() => window.__tour.live.cityReady, null, { timeout: 30000 })
    const shown = () =>
      page.evaluate(() => [...document.querySelectorAll('.citylabel')].filter((el) => getComputedStyle(el).visibility === 'visible').length)
    await page.waitForFunction(() => Number(document.querySelector('.citylabel')?.style.opacity) > 0.99, null, { timeout: 5000 })
    expect((await shown()) === 5, `se văd ${await shown()} etichete din 5`)
    const boxes = await page.evaluate(() =>
      [...document.querySelectorAll('.citylabel')]
        .filter((el) => getComputedStyle(el).visibility === 'visible')
        .map((el) => {
          const r = el.querySelector('.citylabel__name').getBoundingClientRect()
          return r.left >= 0 && r.right <= innerWidth && r.top >= 64 && r.bottom <= innerHeight
        }),
    )
    expect(boxes.every(Boolean), 'o etichetă iese din ecran')
    await page.evaluate((y) => window.scrollTo(0, y), anchors[PALACE])
    await waitForCamera(page)
    expect((await shown()) === 0, 'o etichetă a orașului a rămas vizibilă la palat')
    expect((await page.evaluate(() => window.__tour.live.city)) === 0, 'macheta orașului nu s-a retras')
  })

  await check('„Coboară spre palat” duce la macheta mare și scrie ancora în adresă', async () => {
    await page.evaluate((y) => window.scrollTo(0, y), anchors[TODAY])
    await waitForCamera(page)
    await page.click('#oras .descend')
    await page.waitForFunction((y) => Math.abs(window.scrollY - y) < 2, anchors[PALACE], { timeout: 8000 })
    await waitForCamera(page)
    expect((await currentStop(page)) === PALACE, `s-a așezat pe oprirea ${await currentStop(page)}`)
    expect((await page.evaluate(() => location.hash)) === '#palat', 'ancora din adresă lipsește')
  })

  await check('linkul „Hartă” zboară la hartă și scrie ancora în adresă', async () => {
    await page.evaluate((y) => window.scrollTo(0, y), anchors[TODAY])
    await waitForCamera(page)
    await page.click('.topbar__nav a[href="#harta"]')
    await page.waitForFunction(() => window.__tour.live.flightTo === null, null, { timeout: 15000 })
    await waitForCamera(page)
    expect((await currentStop(page)) === MAP, 'nu a ajuns la hartă')
    expect((await page.evaluate(() => location.hash)) === '#harta', 'ancora din adresă lipsește')
  })

  await check('din legenda hărții se ajunge în sală', async () => {
    await page.click('.legend__item[href="#sala-unirii"]')
    await page.waitForFunction(() => window.__tour.live.flightTo === null, null, { timeout: 15000 })
    await waitForCamera(page)
    expect((await currentStop(page)) === UNIRII, 'nu a ajuns în Sala Unirii')
  })

  // The archive: first after the palace, on the map with the halls (listed first), grey, and dark at the board.
  await check('the map lists the archive first, and its legend leads into the dark demolitions room', async () => {
    await page.evaluate((y) => window.scrollTo(0, y), anchors[MAP])
    await waitForCamera(page)
    const legend = await page.locator('.legend__item').evaluateAll((items) => items.map((item) => item.getAttribute('href')))
    expect(legend.length === 7 && legend[0] === '#demolarile', `the legend is ${legend.join(' ')}`)
    expect((await page.locator('.pin[href="#demolarile"]').count()) === 1, 'the demolitions room has no pin')
    expect((await page.evaluate(() => window.__tour.live.archive)) === 0, 'the map is grey')
    await page.click('.legend__item[href="#demolarile"]')
    await page.waitForFunction(() => window.__tour.live.flightTo === null && location.hash === '#demolarile', null, {
      timeout: 15000,
    })
    await waitForCamera(page)
    expect((await currentStop(page)) === DEMOLITIONS, `settled on stop ${await currentStop(page)}`)
    const live = await page.evaluate(() => ({ archive: window.__tour.live.archive, dark: window.__tour.live.dark }))
    expect(live.archive > 0.99 && live.dark > 0.99, `the room is not grey and dark: ${JSON.stringify(live)}`)
  })

  await check('the demolitions room shows photos, one at a time and full size', async () => {
    const text = (selector) => page.evaluate((s) => document.querySelector(s).textContent.trim(), selector)
    expect((await text('#demolarile .panel__index')) === 'The archive · file 1 of 3', 'the panel does not say it is in the archive')
    // Arriving goes straight to photo 1. The room shows only the board: the panel and the card step aside, and the
    // way on is the ← → buttons on the photo's red pins.
    expect((await text('#demolarile .recording__count')) === 'Photo 1 of 4', 'the room does not open on photo 1')
    // Unseen (opacity 0) but still reachable by Tab, which shows them.
    const seen = (selector) => page.evaluate((s) => getComputedStyle(document.querySelector(s)).opacity !== '0', selector)
    expect(!(await seen('#demolarile .panel')), 'the room panel is still on screen')
    expect(!(await seen('#demolarile .recording')), 'the card is still on screen')
    const back = page.locator('#demolarile .boardnav__step').first()
    const next = page.locator('#demolarile .boardnav__step').nth(1)
    await next.waitFor({ state: 'visible', timeout: 8000 })
    expect((await next.getAttribute('aria-label')) === 'Next photo: Lorries and rubble on a dirt road', 'the → button is wrong')
    await next.click()
    expect((await text('#demolarile .recording__count')) === 'Photo 2 of 4', '→ did not change the photo')
    // The halls keep their wording, also Cuza, whose test slides are images.
    expect((await text('#sala-alexandru-ioan-cuza .recording__count')) === 'Video 1 of 3', 'Cuza counts photos')
    // The camera follows the string: close on the print, not on the whole board.
    const close = await page
      .waitForFunction(() => window.__tour.live.boardFocus > 0.99, null, { timeout: 8000 })
      .then(() => true)
      .catch(() => false)
    expect(close, 'the camera did not come close to the photo')
    await back.click()
    await back.click()
    expect((await text('#demolarile .recording__count')) === 'The board', '← from photo 1 does not show the whole board')
    expect((await page.locator('#demolarile .icon-btn[aria-label="Open the photo full size"]').count()) === 0, 'the board has a full size')
    // Without the room's labels, the photos carry no "Source to be added" line.
    expect(
      !(await page.evaluate(() => document.getElementById('demolarile').textContent.includes('Source to be added'))),
      'a pending source is shown',
    )
  })

  await check('on the whole board, the discs and a click on a photo lead to it; a second click opens it full size', async () => {
    await page.waitForFunction(() => window.__tour.live.boardFocus === 0 && window.__tour.printOnScreen, null, { timeout: 8000 })
    await page.waitForTimeout(1500)
    await page.locator('#demolarile .boardnav__disc').nth(3).click()
    const four = await page.evaluate(() => document.querySelector('#demolarile .recording__count').textContent.trim())
    expect(four === 'Photo 4 of 4', `disc 4 showed ${four}`)
    // The buttons travel with the photo while the camera glides: click once it is there.
    await page.waitForFunction(() => window.__tour.live.boardFocus > 0.99, null, { timeout: 8000 })
    await page.waitForTimeout(600)
    // Esc on a photo goes back to the whole board.
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => window.__tour.live.boardFocus === 0, null, { timeout: 8000 })
    await page.waitForTimeout(1500)
    const at = () => page.evaluate(() => window.__tour.printOnScreen(2))
    const first = await at()
    await page.mouse.click(first.x, first.y)
    const count = await page.evaluate(() => document.querySelector('#demolarile .recording__count').textContent.trim())
    expect(count === 'Photo 3 of 4', `the click showed ${count}`)
    await page.waitForFunction(() => window.__tour.live.boardFocus > 0.99, null, { timeout: 8000 })
    const second = await at()
    await page.mouse.click(second.x, second.y)
    await page.waitForSelector('#demolarile dialog[open] img', { timeout: 3000 })
    // Esc closes the full-size photo first, and stays on it; a second Esc shows the whole board.
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => !document.querySelector('#demolarile dialog[open]'), null, { timeout: 3000 })
    const kept = await page.evaluate(() => document.querySelector('#demolarile .recording__count').textContent.trim())
    expect(kept === 'Photo 3 of 4', `the first Esc left ${kept}`)
    await page.keyboard.press('Escape')
    const board = await page.evaluate(() => document.querySelector('#demolarile .recording__count').textContent.trim())
    expect(board === 'The board', `the second Esc left ${board}`)
  })

  await check('the demolitions room has its investigation board drawn on the end wall', async () => {
    const board = await page
      .waitForFunction(() => window.__tour.board, null, { timeout: 15000 })
      .then((handle) => handle.jsonValue())
      .catch(() => null)
    expect(board && board.width > 1000 && board.height > 300, 'the board was not drawn')
  })

  await check('macheta se rotește cu drag și cu săgețile pe exterior', async () => {
    await page.evaluate((y) => window.scrollTo(0, y), anchors[PALACE])
    await waitForCamera(page)
    const cameraX = () => page.evaluate(() => window.__tour.cameraX())
    const start = await cameraX()
    await page.mouse.move(900, 450)
    await page.mouse.down()
    await page.mouse.move(700, 450, { steps: 6 })
    const during = await page.evaluate(() => window.__tour.live.dragging)
    await page.mouse.up()
    expect(during, 'drag-ul nu a fost preluat de scenă')
    const afterDrag = await cameraX()
    expect(Math.abs(afterDrag - start) > 20, `camera s-a mutat doar ${Math.abs(afterDrag - start).toFixed(1)} m`)
    await page.keyboard.press('ArrowRight')
    await page.waitForTimeout(120)
    expect(Math.abs((await cameraX()) - afterDrag) > 10, 'săgeata dreapta nu a rotit macheta')
    const hidden = await page.evaluate(() => document.querySelector('.hint')?.hasAttribute('data-done'))
    expect(hidden, 'indiciul de rotire a rămas pe ecran')
  })

  await check('butoanele + și − apropie și depărtează macheta, iar la plecare cadrul revine', async () => {
    await page.evaluate((y) => window.scrollTo(0, y), anchors[PALACE])
    await waitForCamera(page)
    const distance = () => page.evaluate(() => window.__tour.cameraDistance())
    const settle = () => page.waitForTimeout(900)
    const start = await distance()
    await page.click('.zoom__btn[aria-label="Zoom in"]')
    await settle()
    const near = await distance()
    expect(near < start * 0.85, `după „Apropie”, camera e la ${near.toFixed(0)} m față de ${start.toFixed(0)} m`)
    await page.click('.zoom__btn[aria-label="Zoom out"]')
    await page.click('.zoom__btn[aria-label="Zoom out"]')
    await settle()
    const far = await distance()
    expect(far > start * 1.15, `după „Depărtează”, camera e la ${far.toFixed(0)} m față de ${start.toFixed(0)} m`)
    // Tastatura face același lucru.
    await page.keyboard.press('+')
    await settle()
    expect((await distance()) < far * 0.9, 'tasta + nu a apropiat macheta')
    // Într-o sală butoanele nu se văd, iar la întoarcere palatul are cadrul lui obișnuit.
    await page.evaluate((y) => window.scrollTo(0, y), anchors[GALLERY])
    await waitForCamera(page)
    const hidden = await page.evaluate(() => document.querySelector('.zoom').hasAttribute('data-hidden'))
    expect(hidden, 'butoanele de apropiere se văd într-o sală')
    await page.evaluate((y) => window.scrollTo(0, y), anchors[PALACE])
    await waitForCamera(page)
    await settle()
    const back = await distance()
    expect(Math.abs(back - start) < start * 0.02, `la întoarcere, camera e la ${back.toFixed(0)} m, nu la ${start.toFixed(0)} m`)
  })

  await check('o singură crestătură de rotiță trece la oprirea următoare', async () => {
    await page.evaluate((y) => window.scrollTo(0, y), anchors[TODAY])
    await waitForCamera(page)
    await wheelAndSettle(page, 100)
    expect((await currentStop(page)) === TODAY + 1, `s-a așezat pe oprirea ${await currentStop(page)}`)
  })

  await check('la scroll în sus, pagina se așază pe oprirea de dinainte', async () => {
    await wheelAndSettle(page, -100)
    expect((await currentStop(page)) === TODAY, `s-a așezat pe oprirea ${await currentStop(page)}`)
  })

  await check('one scroll up from today goes back to Uranus, before 1984', async () => {
    await waitForCamera(page)
    await wheelAndSettle(page, -100)
    await waitForCamera(page)
    expect((await currentStop(page)) === PAST, `settled on stop ${await currentStop(page)}`)
    const past = await page.evaluate(() => ({ era: window.__tour.live.era, hash: location.hash }))
    expect(past.era < 0.002, `era before 1984 is ${past.era}`)
    expect(past.hash === '#uranus', `the address has „${past.hash}”`)
    const names = await page.evaluate(() =>
      [...document.querySelectorAll('.citylabel')]
        .filter((el) => getComputedStyle(el).visibility === 'visible')
        .map((el) => el.textContent),
    )
    expect(names.includes('Uranus Street'), `old labels shown: ${names.join(', ')}`)
    expect(!names.includes('National Cathedral'), 'a label of today is shown before 1984')
    await page.keyboard.press('Home')
    await page.waitForFunction((y) => Math.abs(window.scrollY - y) < 2, anchors[TODAY], { timeout: 8000 })
    await waitForCamera(page)
    expect((await page.evaluate(() => window.__tour.live.era)) > 0.998, 'Home did not come back to today')
  })

  await check('moved churches: a chip flies to the church and opens its panel; Esc comes back', async () => {
    await page.evaluate((y) => window.scrollTo(0, y), anchors[TODAY])
    await waitForCamera(page)
    await page.click('.churches__toggle')
    expect((await page.locator('.churches__chip').count()) === 6, 'there are not 6 church chips')
    await page.waitForFunction(() => window.__tour.live.churches === 1, null, { timeout: 5000 })
    const named = await page.evaluate(
      () =>
        [...document.querySelectorAll('.citylabel[data-kind="church"]')].filter(
          (el) => getComputedStyle(el).visibility === 'visible',
        ).length,
    )
    expect(named >= 3, `only ${named} church names on the model`)
    const before = await page.evaluate(() => window.__tour.cameraDistance())
    // A direct click: Playwright's own scroll-into-view step misjudges the chip column and scrolls the page.
    await page.locator('.churches__chip').first().evaluate((el) => el.click())
    await page.waitForFunction(() => window.__tour.live.focus === 1, null, { timeout: 8000 })
    const near = await page.evaluate(() => window.__tour.cameraDistance())
    expect(near < before * 0.6, `the camera is at ${near.toFixed(0)} m, from ${before.toFixed(0)} m`)
    const panel = await page.evaluate(() => ({
      name: document.querySelector('.churchpanel h2')?.textContent,
      photo: (() => {
        const img = document.querySelector('.churchpanel img')
        return Boolean(img && img.complete && img.naturalWidth > 0)
      })(),
    }))
    expect(panel.name === 'Mihai Vodă Church', `the panel shows „${panel.name}”`)
    expect(panel.photo, 'the photo did not load')
    await page.keyboard.press('ArrowRight')
    await page.waitForFunction(() => document.querySelector('.churchpanel h2')?.textContent === 'Antim Monastery', null, {
      timeout: 3000,
    })
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => window.__tour.live.focus === 0, null, { timeout: 8000 })
    await waitForCamera(page)
    const back = await page.evaluate(() => window.__tour.cameraDistance())
    expect(Math.abs(back - before) < before * 0.02, `back at ${back.toFixed(0)} m, not ${before.toFixed(0)} m`)
    const focused = await page.evaluate(() => document.activeElement?.className)
    expect(String(focused).includes('churches__chip'), `the focus went to „${focused}”`)
    await page.click('.churches__toggle')
    expect((await page.locator('.churches__chip').count()) === 0, 'the chips stayed after turning the mode off')
  })

  await check('“Show what was built” lays the plan over the old neighbourhood, on request', async () => {
    await page.evaluate((y) => window.scrollTo(0, y), anchors[PAST])
    await waitForCamera(page)
    const button = page.locator('#uranus .built__button')
    expect((await button.getAttribute('aria-pressed')) === 'false', 'the plan is on before the click')
    await button.click()
    expect((await button.getAttribute('aria-pressed')) === 'true', 'the button did not turn on')
    await page.waitForFunction(() => window.__tour.live.plan === 1, null, { timeout: 5000 })
    const named = await page.evaluate(() =>
      [...document.querySelectorAll('.citylabel[data-kind="plan"]')]
        .filter((el) => getComputedStyle(el).visibility === 'visible')
        .map((el) => el.textContent),
    )
    expect(named.includes('Palace of the Parliament'), `plan labels shown: ${named.join(', ')}`)
    expect((await page.locator('.built__key').count()) === 1, 'the key of the plan is missing')
    await button.click()
    expect((await button.getAttribute('aria-pressed')) === 'false', 'the button did not turn off')
    await page.waitForFunction(() => window.__tour.live.plan === 0, null, { timeout: 5000 })
  })

  await check('săgețile sus/jos trec din oprire în oprire', async () => {
    await page.evaluate((y) => window.scrollTo(0, y), anchors[TODAY])
    await waitForCamera(page)
    await page.keyboard.press('ArrowDown')
    await page.waitForFunction((y) => Math.abs(window.scrollY - y) < 2, anchors[TODAY + 1], { timeout: 8000 })
    await page.keyboard.press('ArrowDown')
    await page.waitForFunction((y) => Math.abs(window.scrollY - y) < 2, anchors[TODAY + 2], { timeout: 8000 })
    await page.keyboard.press('ArrowUp')
    await page.waitForFunction((y) => Math.abs(window.scrollY - y) < 2, anchors[TODAY + 1], { timeout: 8000 })
  })

  await check('Tab duce turul pe secțiunea elementului focusat', async () => {
    // From the last archive room into the first hall (the demolitions board has only its on-board buttons).
    await page.evaluate((y) => window.scrollTo(0, y), anchors[GALLERY - 1])
    await waitForCamera(page)
    await page.evaluate(() => {
      const items = [...document.querySelectorAll('#machetele a[href], #machetele button')].filter((el) => el.offsetParent)
      items.at(-1).focus()
    })
    await page.keyboard.press('Tab')
    const focused = await page.evaluate(() => document.activeElement?.closest('main > section')?.id)
    expect(focused === 'galeria-de-onoare', `focusul e în ${focused}`)
    await page.waitForFunction((y) => Math.abs(window.scrollY - y) < 2, anchors[GALLERY], { timeout: 8000 })
    const visible = await page.evaluate(() => {
      const rect = document.activeElement.getBoundingClientRect()
      return rect.top >= 0 && rect.bottom <= window.innerHeight
    })
    expect(visible, 'linkul focusat nu e în fereastră')
  })

  await check('după Enter pe „Hartă”, Tab continuă din secțiunea hărții', async () => {
    await page.evaluate((y) => window.scrollTo(0, y), anchors[TODAY])
    await waitForCamera(page)
    await page.focus('.topbar__nav a[href="#harta"]')
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => window.__tour.live.flightTo === null, null, { timeout: 15000 })
    await waitForCamera(page)
    await page.keyboard.press('Tab')
    const focused = await page.evaluate(() => document.activeElement?.closest('main > section')?.id)
    expect(focused === 'harta', `focusul a ajuns în ${focused}`)
    expect((await currentStop(page)) === MAP, 'pagina a plecat de pe hartă')
  })

  await check('butonul Înapoi revine la oprirea de dinainte', async () => {
    await page.evaluate((y) => window.scrollTo(0, y), anchors[TODAY])
    await waitForCamera(page)
    await page.click('.topbar__nav a[href="#harta"]')
    await page.waitForFunction(() => window.__tour.live.flightTo === null, null, { timeout: 15000 })
    await page.goBack()
    await page.waitForFunction((y) => window.__tour.live.flightTo === null && Math.abs(window.scrollY - y) < 2, anchors[TODAY], {
      timeout: 15000,
    })
  })

  await check('the construction room is one screen; its steps and ← → move between stages', async () => {
    const i = sections.indexOf('constructia')
    const step = () => page.evaluate(() => document.querySelector('#constructia .site__step span').textContent.trim())
    const reach = (n) =>
      page.waitForFunction((label) => document.querySelector('#constructia .site__step span').textContent.includes(label), `Stage ${n} of`, {
        timeout: 8000,
      })
    await page.evaluate((y) => window.scrollTo(0, y), anchors[i])
    await waitForCamera(page)
    expect((await step()) === 'Stage 1 of 5', `the room opens on „${await step()}”`)
    const extra = await page.evaluate(() => document.getElementById('constructia').getBoundingClientRect().height - window.innerHeight)
    expect(Math.abs(extra) < 2, `the room is taller than the screen by ${extra}px: a scroll would stay in it`)
    await page.click('#constructia .site__steps li:nth-child(5) button')
    await reach(5)
    await page.evaluate(() => document.activeElement.blur())
    await page.keyboard.press('ArrowLeft')
    await reach(4)
    expect((await page.locator('#constructia .site__detail[data-on] img').count()) === 1, 'stage 4 shows no close-up')
  })

  const count = (id) => page.evaluate((room) => document.querySelector(`#${room} .recording__count`).textContent.trim(), id)

  await check('filmările se schimbă din săgeți, din puncte, din tastatură și cu swipe', async () => {
    await page.evaluate((y) => window.scrollTo(0, y), anchors[GALLERY])
    await waitForCamera(page)
    const room = 'galeria-de-onoare'
    expect((await count(room)) === 'Video 1 of 3', `pornește cu „${await count(room)}”`)
    await page.click(`#${room} .round[aria-label="Next video"]`)
    expect((await count(room)) === 'Video 2 of 3', 'săgeata nu a schimbat filmarea')
    await page.click(`#${room} .dots li:nth-child(3) .dot`)
    expect((await count(room)) === 'Video 3 of 3', 'punctul nu a schimbat filmarea')
    await page.evaluate(() => document.activeElement.blur())
    await page.keyboard.press('ArrowRight')
    expect((await count(room)) === 'Video 1 of 3', 'săgeata dreapta nu a trecut de la ultima la prima')
    await page.mouse.move(1050, 420)
    await page.mouse.down()
    await page.mouse.move(700, 425, { steps: 8 })
    const pulled = await page.evaluate(() => window.__tour.live.swipe)
    await page.mouse.up()
    expect(pulled > 0.5, `în timpul gestului, holograma a fost trasă doar ${pulled}`)
    expect((await count(room)) === 'Video 2 of 3', `după swipe: „${await count(room)}”`)
    const y = await page.evaluate(() => window.scrollY)
    expect(Math.abs(y - anchors[GALLERY]) < 2, 'swipe-ul a mișcat pagina')
  })

  await check('o filmare se poate deschide mare, cu comenzile browserului', async () => {
    await page.evaluate((y) => window.scrollTo(0, y), anchors[UNIRII])
    await waitForCamera(page)
    await page.click('#sala-unirii .icon-btn[aria-label="Open the video full size"]')
    await page.waitForSelector('#sala-unirii dialog[open] video[controls]', { timeout: 3000 })
    const hologram = await page.evaluate(() => window.__tour.playing['sala-unirii']()[0])
    expect(!hologram, 'holograma a continuat să ruleze sub casetă')
    // The video's own controls must get the pointer: the card's swipe (the dialog sits inside the card) once
    // captured it, so play, the timeline and full screen did nothing, and a drag along the timeline changed video.
    const before = await page.locator('#sala-unirii .recording__count').textContent()
    await page.evaluate(() => {
      const video = document.querySelector('#sala-unirii dialog[open] video')
      window.__videoUps = 0
      video.addEventListener('pointerup', () => (window.__videoUps += 1))
    })
    const box = await page.locator('#sala-unirii dialog[open] video').boundingBox()
    await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.5)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.5, { steps: 6 })
    const swiped = await page.evaluate(() => window.__tour.live.swipe)
    await page.mouse.up()
    expect(swiped === 0, `a drag inside the full-size video moved the hologram (${swiped})`)
    expect((await page.evaluate(() => window.__videoUps)) > 0, 'the full-size video did not get the pointer')
    expect((await page.locator('#sala-unirii .recording__count').textContent()) === before, 'a drag on the video changed video')
    await page.click('#sala-unirii dialog[open] .btn')
    expect((await page.locator('#sala-unirii dialog[open]').count()) === 0, 'caseta nu s-a închis')
    await page.click('#sala-unirii .icon-btn[aria-label="Play the video"]')
  })

  await check('filmarea video rulează doar cât sala e activă', async () => {
    await page.evaluate((y) => window.scrollTo(0, y), anchors[UNIRII])
    await waitForCamera(page)
    await page.waitForFunction(() => window.__tour.playing['sala-unirii']()[0] === true, null, { timeout: 8000 })
    // The first video here is a documentary with sound, so the player shows its sound button.
    expect((await page.locator('#sala-unirii .icon-btn[aria-label*="sound"]').count()) === 1, 'the documentary has no sound button')
    await page.click('#sala-unirii .icon-btn[aria-label="Pause"]')
    await page.waitForFunction(() => window.__tour.playing['sala-unirii']()[0] === false, null, { timeout: 3000 })
    await page.click('#sala-unirii .icon-btn[aria-label="Play the video"]')
    await page.waitForFunction(() => window.__tour.playing['sala-unirii']()[0] === true, null, { timeout: 3000 })
    await page.click('#sala-unirii .round[aria-label="Next video"]')
    await page.waitForFunction(() => window.__tour.playing['sala-unirii']()[0] === false, null, { timeout: 5000 })
    await page.click('#sala-unirii .round[aria-label="Previous video"]')
    await page.waitForFunction(() => window.__tour.playing['sala-unirii']()[0] === true, null, { timeout: 5000 })
    await page.evaluate((y) => window.scrollTo(0, y), anchors[UNIRII + 1])
    await waitForCamera(page)
    await page.waitForFunction(() => window.__tour.playing['sala-unirii']()[0] === false, null, { timeout: 5000 })
  })

  await check('a click on the video in the hologram opens it full size', async () => {
    await page.evaluate((y) => window.scrollTo(0, y), anchors[UNIRII])
    await waitForCamera(page)
    const size = page.viewportSize()
    await page.mouse.click(size.width * 0.64, size.height * 0.38)
    await page.waitForSelector('#sala-unirii dialog[open] video[controls]', { timeout: 3000 })
    expect(!(await page.evaluate(() => window.__tour.playing['sala-unirii']()[0])), 'the hologram kept playing under the dialog')
    await page.click('#sala-unirii dialog[open] .btn')
    await page.click('#sala-unirii .icon-btn[aria-label="Play the video"]')
  })

  await check('the 1:1 models room opens its plaster model in 3D and stops the tour scene meanwhile', async () => {
    await page.evaluate((y) => window.scrollTo(0, y), anchors[sections.indexOf('machetele')])
    await waitForCamera(page)
    expect((await page.locator('#machetele .recording__count').textContent()).includes('Photo 1 of 3'), 'the room has no 3 photos')
    await page.click('#machetele .icon-btn[aria-label^="Turn the plaster model in 3D"]')
    await page.waitForSelector('#machetele .model-viewer[open] canvas', { timeout: 5000 })
    const before = await page.evaluate(() => window.__tour.live.frames)
    await page.waitForTimeout(400)
    expect((await page.evaluate(() => window.__tour.live.frames)) === before, 'the tour scene kept drawing under the viewer')
    await page.click('#machetele .model-viewer .btn')
    await page.waitForFunction(() => !document.querySelector('#machetele .model-viewer[open]'), null, { timeout: 3000 })
    await page.waitForFunction((n) => window.__tour.live.frames > n + 2, before, { timeout: 5000 })
  })

  await check('sala reală 360° se deschide doar la cerere și oprește macheta', async () => {
    await page.evaluate((y) => window.scrollTo(0, y), anchors[GALLERY])
    await waitForCamera(page)
    const withView = await page.evaluate(() =>
      [...document.querySelectorAll('main > section.room')].filter((s) => s.querySelector('.view__real')).map((s) => s.id),
    )
    expect(withView.includes('galeria-de-onoare'), 'galeria nu are butonul 360°')
    expect(!withView.includes('sala-unirii'), 'Sala Unirii are buton 360° fără să aibă panoramă')
    expect(google.length === 0, `pagina a cerut ${google.length} adrese Google înainte de clic: ${google[0]}`)
    expect((await page.locator('iframe').count()) === 0, 'cadrul există înainte de clic')
    await page.click('#galeria-de-onoare .view__real')
    await page.waitForSelector('dialog.real[open] iframe', { timeout: 3000 })
    const src = await page.getAttribute('dialog.real iframe', 'src')
    expect(src.startsWith('https://www.google.com/maps/embed'), `cadrul are adresa ${src}`)
    expect(src.includes('14eTnatAqjBDRpLrMDlVdg'), 'adresa cadrului nu are panorama galeriei')
    const before = await page.evaluate(() => window.__tour.live.frames)
    await page.waitForTimeout(500)
    const drawn = (await page.evaluate(() => window.__tour.live.frames)) - before
    expect(drawn <= 1, `scena a mai desenat ${drawn} cadre sub foaia 360°`)
    await page.click('dialog.real .icon-btn[aria-label="Next video"]')
    expect((await count('galeria-de-onoare')) === 'Video 3 of 3', `filmarea din sală e „${await count('galeria-de-onoare')}”`)
    const y = await page.evaluate(() => window.scrollY)
    await page.keyboard.press('ArrowDown')
    await page.waitForTimeout(300)
    expect(Math.abs((await page.evaluate(() => window.scrollY)) - y) < 2, 'săgeata jos a mișcat pagina de sub foaie')
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => !document.querySelector('dialog.real[open]'), null, { timeout: 3000 })
    const focused = await page.evaluate(() => document.activeElement?.className)
    expect(String(focused).includes('view__real'), `focusul a rămas pe „${focused}”`)
    // Butonul Înapoi închide foaia și lasă turul în aceeași sală.
    await page.waitForTimeout(300)
    await page.click('#galeria-de-onoare .view__real')
    await page.waitForSelector('dialog.real[open] iframe', { timeout: 3000 })
    await page.goBack()
    await page.waitForFunction(() => !document.querySelector('dialog.real[open]'), null, { timeout: 3000 })
    await page.waitForTimeout(600)
    expect(Math.abs((await page.evaluate(() => window.scrollY)) - anchors[GALLERY]) < 2, 'Înapoi a mutat turul din sală')
    const again = await page.evaluate(() => window.__tour.live.frames)
    await page.waitForFunction((n) => window.__tour.live.frames > n + 4, again, { timeout: 5000 })
  })

  await check('fiecare pin de pe hartă duce în sala lui', async () => {
    const ids = await page.evaluate(() => [...document.querySelectorAll('.pin')].map((pin) => pin.getAttribute('href')))
    expect(ids.length === 7, `sunt ${ids.length} pinuri`)
    for (let i = 0; i < ids.length; i++) {
      await page.evaluate((y) => window.scrollTo(0, y), anchors[MAP])
      await waitForCamera(page)
      const label = page.locator(`.pin[href="${ids[i]}"] .pin__label`)
      await label.waitFor({ state: 'visible', timeout: 5000 })
      const box = await label.boundingBox()
      expect(box && box.x > 0 && box.x + box.width < 1280 && box.y > 64 && box.y + box.height < 800, `pinul ${ids[i]} iese din ecran`)
      await label.click()
      // De pe hartă, sala vecină se atinge prin derulare, celelalte prin zbor: așteptăm să ajungă pagina.
      await page.waitForFunction(
        (y) => window.__tour.live.flightTo === null && Math.abs(window.scrollY - y) < 2,
        anchors[sections.indexOf(ids[i].slice(1))],
        { timeout: 15000 },
      )
      await waitForCamera(page)
      const stop = sections.indexOf(ids[i].slice(1))
      expect((await currentStop(page)) === stop, `pinul ${ids[i]} a dus la oprirea ${await currentStop(page)}`)
      expect((await page.evaluate(() => location.hash)) === ids[i], 'adresa nu are ancora sălii')
    }
  })

  await check('pinurile se ascund în afara hărții', async () => {
    await page.evaluate((y) => window.scrollTo(0, y), anchors[UNIRII])
    await waitForCamera(page)
    const visible = await page.evaluate(() => [...document.querySelectorAll('.pin')].some((pin) => getComputedStyle(pin).visibility === 'visible'))
    expect(!visible, 'un pin a rămas vizibil într-o sală')
  })

  await check('rotița derulează pagina și peste machetă', async () => {
    await page.evaluate((y) => window.scrollTo(0, y), anchors[TODAY])
    await page.mouse.move(900, 450)
    await page.mouse.wheel(0, 300)
    await page.waitForFunction((y) => window.scrollY > y, anchors[TODAY], { timeout: 3000 })
  })

  await check('panourile de sticlă estompează scena și în versiunea construită', async () => {
    const blur = await page.evaluate(() => {
      const style = getComputedStyle(document.querySelector('#galeria-de-onoare .panel'))
      return style.backdropFilter || style.webkitBackdropFilter
    })
    expect(String(blur).includes('blur'), `filtrul de fundal al panoului e „${blur}”`)
  })

  await check('fără erori în consolă', async () => {
    expect(errors.length === 0, errors.join(' | '))
  })

  await context.close()

  const direct = await openTour(browser, site.url, { width: 1280, height: 800, hash: '#sala-unirii' })
  await check('un link direct către o sală pornește în sala aceea', async () => {
    await waitForCamera(direct.page)
    const state = await direct.page.evaluate((i) => ({
      t: window.__tour.live.t,
      y: window.scrollY,
      anchor: window.__tour.anchors()[i],
      hash: location.hash,
    }), UNIRII)
    expect(Math.abs(state.t - UNIRII) < 0.01, `turul e la t=${state.t}`)
    expect(Math.abs(state.y - state.anchor) < 2, `scroll la ${state.y}, ancora la ${state.anchor}`)
    expect(state.hash === '#sala-unirii', `ancora din adresă e „${state.hash}”`)
  })
  await direct.context.close()

  const before = await openTour(browser, site.url, { width: 1280, height: 800, hash: '#uranus' })
  await check('a direct link to #uranus opens before 1984', async () => {
    await waitForCamera(before.page)
    const state = await before.page.evaluate(() => ({ y: scrollY, era: window.__tour.live.era, hash: location.hash }))
    expect(state.y < 2, `scroll at ${state.y}`)
    expect(state.era === 0, `era is ${state.era}`)
    expect(state.hash === '#uranus', `the address has „${state.hash}”`)
    expect(before.errors.length === 0, before.errors.join(' | '))
  })
  await before.context.close()

  const low = await openTour(browser, site.url, { width: 1100, height: 420 })
  await check('o secțiune mai înaltă decât fereastra se poate citi până jos', async () => {
    // Cu „Despre sală” deschis, panoul nu mai încape într-o fereastră joasă.
    await low.page.evaluate(() => document.querySelector('#galeria-de-onoare .about').setAttribute('open', ''))
    await low.page.waitForTimeout(300)
    const info = await low.page.evaluate((i) => {
      const section = document.getElementById('galeria-de-onoare')
      return { top: window.__tour.anchors()[i], extra: section.offsetHeight - window.innerHeight }
    }, GALLERY)
    expect(info.extra > 20, `secțiunea încape în fereastră (diferență ${info.extra} px); testul nu verifică nimic`)
    const target = info.top + info.extra - 4
    await low.page.evaluate((y) => window.scrollTo(0, y), target)
    await low.page.waitForTimeout(700)
    const state = await low.page.evaluate(() => ({ y: window.scrollY, t: window.__tour.live.tTarget }))
    expect(Math.abs(state.y - target) < 3, `pagina a fost mutată la ${state.y}`)
    expect(Math.abs(state.t - GALLERY) < 0.01, `turul a plecat din sală (t=${state.t})`)
  })
  await low.context.close()

  const phone = await openTour(browser, site.url, { width: 390, height: 844, scale: 2, mobile: true })
  await check('pe telefon, un swipe în sus trece la sala următoare', async () => {
    const tops = await phone.page.evaluate(() => window.__tour.anchors())
    // From the last archive room into the first hall.
    await phone.page.evaluate((y) => window.scrollTo(0, y), tops[GALLERY - 1])
    await waitForCamera(phone.page)
    const session = await phone.context.newCDPSession(phone.page)
    await session.send('Input.synthesizeScrollGesture', { x: 195, y: 600, yDistance: -260, speed: 900 })
    await phone.page.waitForFunction((y) => Math.abs(window.scrollY - y) < 2, tops[GALLERY], { timeout: 10000 })
  })
  await check('pe telefon, un swipe orizontal pe hologramă schimbă filmarea', async () => {
    const session = await phone.context.newCDPSession(phone.page)
    const touch = (type, x, y) =>
      session.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
    await touch('touchStart', 300, 230)
    for (let x = 280; x >= 80; x -= 25) await touch('touchMove', x, 232)
    await touch('touchEnd', 80, 232)
    await phone.page.waitForFunction(
      () => document.querySelector('#galeria-de-onoare .recording__count').textContent.trim() === 'Video 2 of 3',
      null,
      { timeout: 5000 },
    )
  })

  await check('pe telefon, în foaia 360° săgețile filmării se văd fără derulare', async () => {
    await phone.page.click('#galeria-de-onoare .view__real')
    await phone.page.waitForSelector('dialog.real[open] iframe', { timeout: 3000 })
    const box = await phone.page.locator('dialog.real .icon-btn[aria-label="Next video"]').boundingBox()
    expect(box && box.y >= 0 && box.y + box.height <= 844, `săgeata e la y=${box?.y}`)
    await phone.page.goBack()
    await phone.page.waitForFunction(() => !document.querySelector('dialog.real[open]'), null, { timeout: 3000 })
  })

  await check('pe telefon, nimic nu iese în lateral', async () => {
    const overflow = await phone.page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow <= 0, `pagina e cu ${overflow} px mai lată decât ecranul`)
  })
  await check('on a phone, a moved church opens as a sheet that fits the screen', async () => {
    const tops = await phone.page.evaluate(() => window.__tour.anchors())
    await phone.page.evaluate((y) => window.scrollTo(0, y), tops[1])
    await waitForCamera(phone.page)
    await phone.page.click('.churches__toggle')
    await phone.page.locator('.churches__chip').first().evaluate((el) => el.click())
    await phone.page.waitForFunction(() => window.__tour.live.focus === 1, null, { timeout: 8000 })
    const box = await phone.page.evaluate(() => {
      const r = document.querySelector('.churchpanel').getBoundingClientRect()
      return { left: r.left, right: r.right, bottom: r.bottom, top: r.top, width: innerWidth, height: innerHeight }
    })
    expect(box.left >= 0 && box.right <= box.width, `the sheet spans ${box.left}–${box.right} px`)
    expect(box.bottom <= box.height && box.top > box.height * 0.4, `the sheet spans ${box.top}–${box.bottom} px high`)
    await phone.page.click('.churchpanel__close')
    await phone.page.waitForFunction(() => window.__tour.live.focus === 0, null, { timeout: 8000 })
  })
  await phone.context.close()

  // Juriul deschide pagina pe telefon: reperele orașului trebuie să încapă și pe cel mai îngust ecran.
  for (const width of [390, 360]) {
    const narrow = await openTour(browser, site.url, { width, height: 780, scale: 2, mobile: true })
    await check(`pe telefon, la ${width} px, cele trei repere ale orașului se văd întregi`, async () => {
      await narrow.page.waitForFunction(() => window.__tour.live.cityReady, null, { timeout: 30000 })
      await waitForCamera(narrow.page)
      await narrow.page.waitForFunction(
        () => [...document.querySelectorAll('.citylabel')].filter((el) => Number(el.style.opacity) > 0.99).length === 3,
        null,
        { timeout: 5000 },
      )
      const boxes = await narrow.page.evaluate(() =>
        [...document.querySelectorAll('.citylabel')]
          .filter((el) => getComputedStyle(el).visibility === 'visible')
          .map((el) => {
            const r = el.querySelector('.citylabel__name').getBoundingClientRect()
            return { name: el.textContent, inside: r.left >= 0 && r.right <= innerWidth, left: r.left, right: r.right }
          }),
      )
      expect(boxes.length === 3, `se văd ${boxes.length} repere`)
      for (const box of boxes) expect(box.inside, `„${box.name}” iese din ecran (${box.left.toFixed(0)}–${box.right.toFixed(0)} px)`)
      // Punctele stau departe de margine, ca legănarea machetei să nu le scoată din cadru.
      const margins = await narrow.page.evaluate(() =>
        [...document.querySelectorAll('.citylabel')]
          .filter((el) => getComputedStyle(el).visibility === 'visible')
          .map((el) => {
            const x = new DOMMatrix(getComputedStyle(el).transform).m41
            return Math.min(x, innerWidth - x)
          }),
      )
      expect(Math.min(...margins) > 40, `un reper e la ${Math.min(...margins).toFixed(0)} px de margine`)
    })
    await narrow.context.close()
  }

  // Fără WebGL: pagina trebuie să rămână întreagă, cu filmările mutate în carduri.
  const plain = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  await plain.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      return String(type).startsWith('webgl') ? null : original.call(this, type, ...rest)
    }
  })
  const bare = await plain.newPage()
  const bareErrors = []
  bare.on('pageerror', (error) => bareErrors.push(String(error)))
  await bare.goto(site.url, { waitUntil: 'load' })
  await check('fără WebGL, pagina spune ce lipsește și arată filmările în carduri', async () => {
    await bare.waitForSelector('.notice', { timeout: 8000 })
    expect((await bare.locator('.stage canvas').count()) === 0, 'scena a fost totuși montată')
    // One card per room, except the construction room, which shows its stages in a frame of its own.
    expect((await bare.locator('.recording__media').count()) === 6, 'cardurile nu arată filmările')
    expect((await bare.locator('#constructia .site__layer').count()) === 5, 'the construction room has no stages')
    expect((await bare.locator('#sala-unirii video.recording__media').count()) === 1, 'filmarea video nu are player')
    await bare.click('.topbar__nav a[href="#harta"]')
    const tops = await bare.evaluate(() => window.__tour.anchors())
    await bare.waitForFunction((y) => Math.abs(window.scrollY - y) < 2, tops[MAP], { timeout: 8000 })
    await bare.click('.legend__item[href="#sala-unirii"]')
    await bare.waitForFunction((y) => Math.abs(window.scrollY - y) < 2, tops[UNIRII], { timeout: 8000 })
    expect(bareErrors.length === 0, bareErrors.join(' | '))
  })
  await plain.close()

  const reduced = await openTour(browser, site.url, { width: 1280, height: 800, reducedMotion: true })
  await check('cu mișcare redusă, saltul la hartă e instantaneu', async () => {
    await reduced.page.click('.topbar__nav a[href="#harta"]')
    await reduced.page.waitForFunction(
      () => window.__tour.live.flightTo === null && Math.abs(window.__tour.live.t - (window.__tour.anchors().length - 1)) < 0.01,
      null,
      { timeout: 1500 },
    )
  })
  await check('cu mișcare redusă, pagina nu se așază singură', async () => {
    const tops = await reduced.page.evaluate(() => window.__tour.anchors())
    const y = tops[2] + (tops[3] - tops[2]) * 0.4
    await reduced.page.evaluate((top) => window.scrollTo(0, top), y)
    await reduced.page.waitForTimeout(600)
    const now = await reduced.page.evaluate(() => window.scrollY)
    expect(Math.abs(now - y) < 2, `pagina a fost mutată de la ${y} la ${now}`)
  })
  await reduced.context.close()

  // ——— Pagina de istorie ———
  const historyUrl = new URL('history/', site.url).href
  const hist = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'ro-RO' })
  const hp = await hist.newPage()
  const histErrors = []
  hp.on('pageerror', (error) => histErrors.push(String(error)))
  hp.on('console', (message) => message.type() === 'error' && histErrors.push(message.text()))
  await hp.goto(historyUrl, { waitUntil: 'load' })

  await check('istorie: macheta desenează și capitolele au toate ancora lor', async () => {
    await hp.waitForSelector('main[data-scene="ready"]', { timeout: 20000 })
    const ids = await hp.$$eval('.chapter', (els) => els.map((el) => el.id))
    expect(ids.length === 11 && new Set(ids).size === 11, `capitole: ${ids.join(', ')}`)
    const toc = await hp.$$eval('.toc a', (els) => els.map((el) => el.getAttribute('href')))
    expect(toc.join() === ids.map((id) => `#${id}`).join(), 'cuprinsul nu duce la capitole')
  })

  await check('istorie: derularea schimbă capitolul curent și umple firul', async () => {
    await hp.evaluate(() => {
      const el = document.getElementById('capitol-santierul')
      window.scrollTo(0, el.getBoundingClientRect().top + scrollY + el.offsetHeight * 0.4 - innerHeight * 0.45)
    })
    await hp.waitForFunction(() => document.querySelector('main').dataset.chapter === '5', null, { timeout: 3000 })
    const state = await hp.$eval('#capitol-santierul', (el) => el.dataset.state)
    expect(state === 'current', `capitolul V e „${state}”`)
    const fill = await hp.$eval('.thread', (el) => parseFloat(el.style.getPropertyValue('--fill')))
    expect(fill > 200, `firul e umplut doar ${fill} px`)
  })

  await check('istorie: cuprinsul duce la capitol', async () => {
    await hp.evaluate(() => window.scrollTo(0, 0))
    await hp.click('.toc a[href="#capitol-cifrele"]')
    await hp.waitForFunction(() => document.querySelector('main').dataset.chapter === '7', null, { timeout: 3000 })
  })

  await check('istorie: imaginile au text alternativ și sursă', async () => {
    const images = await hp.$$eval('.history img', (els) => els.map((el) => el.getAttribute('alt') ?? ''))
    expect(images.length >= 2 && images.every((alt) => alt.length > 20), 'o imagine nu are text alternativ')
    const sources = await hp.$$eval('.figure--photo figcaption a', (els) => els.map((el) => el.href))
    expect(sources.length === images.length && sources.every((s) => s.startsWith('https://commons.wikimedia.org/')), 'o fotografie nu are sursa')
    // Imaginile se încarcă abia când se apropie de fereastră: le aducem pe rând în ea și așteptăm.
    for (const image of await hp.$$('.history img')) await image.scrollIntoViewIfNeeded()
    const loaded = await hp
      .waitForFunction(
        () => [...document.querySelectorAll('.history img')].every((el) => el.complete && el.naturalWidth > 0),
        null,
        { timeout: 8000 },
      )
      .then(
        () => true,
        () => false,
      )
    expect(loaded, 'o fotografie nu s-a încărcat')
  })

  await check('istorie: „Hartă” duce la harta din tur, iar „Istorie” din tur înapoi aici', async () => {
    await hp.click('.topbar__nav a:has-text("Map")')
    await hp.waitForFunction(() => location.hash === '#harta', null, { timeout: 8000 })
    await hp.waitForFunction(
      () => document.querySelector('.stopnav__item[aria-current]')?.getAttribute('href') === '#harta',
      null,
      { timeout: 8000 },
    )
    await hp.click('.topbar__nav a:has-text("History")')
    await hp.waitForURL(/\/history\/$/, { timeout: 8000 })
    expect((await hp.$eval('.topbar__nav a[aria-current="page"]', (el) => el.textContent)) === 'History & architecture', 'pagina curentă nu e marcată')
  })

  await check('istorie: fără erori în consolă', async () => {
    expect(histErrors.length === 0, histErrors.join(' | '))
  })
  await hist.close()

  const histPhone = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  const hph = await histPhone.newPage()
  await hph.goto(historyUrl, { waitUntil: 'load' })
  await check('istorie: pe telefon, nimic nu iese în lateral', async () => {
    await hph.waitForSelector('main[data-scene="ready"]', { timeout: 20000 })
    for (const id of ['capitol-dealul', 'capitol-demolarile', 'capitol-cifrele']) {
      await hph.evaluate((target) => document.getElementById(target).scrollIntoView(), id)
      await hph.waitForTimeout(200)
      const overflow = await hph.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(overflow <= 0, `la ${id}, pagina e cu ${overflow} px mai lată decât ecranul`)
    }
  })
  await histPhone.close()

  const narrow = await browser.newContext({ viewport: { width: 360, height: 760 }, isMobile: true, hasTouch: true })
  const np = await narrow.newPage()
  await check('pe 360 px, bara de sus încape pe ambele pagini', async () => {
    for (const url of [site.url, historyUrl]) {
      await np.goto(url, { waitUntil: 'load' })
      const bar = await np.evaluate(() => {
        const box = (el) => el.getBoundingClientRect()
        const links = [...document.querySelectorAll('.topbar__nav a')].map(box)
        return { brand: box(document.querySelector('.brand')).right, first: links[0].left, last: links.at(-1).right }
      })
      expect(bar.last <= 360, `${url}: ultimul link se termină la ${bar.last} px`)
      expect(bar.brand <= bar.first, `${url}: sigla atinge meniul (${bar.brand} > ${bar.first})`)
    }
  })
  await narrow.close()

  const histPlain = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  await histPlain.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      return String(type).startsWith('webgl') ? null : original.call(this, type, ...rest)
    }
  })
  const hbare = await histPlain.newPage()
  const hbareErrors = []
  hbare.on('pageerror', (error) => hbareErrors.push(String(error)))
  await hbare.goto(historyUrl, { waitUntil: 'load' })
  await check('istorie: fără WebGL, textul rămâne întreg, fără machetă', async () => {
    await hbare.waitForSelector('main[data-scene="failed"]', { timeout: 8000 })
    expect((await hbare.locator('canvas').count()) === 0, 'scena a fost totuși montată')
    expect((await hbare.locator('.chapter').count()) === 11, 'lipsesc capitole')
    expect(hbareErrors.length === 0, hbareErrors.join(' | '))
  })
  await histPlain.close()
} finally {
  await browser.close()
  await site.close()
}

// Citirea linkurilor Arts & Culture, verificată direct pe modul.
const { fromArtsLink, artsView } = await import('../src/content/streetView.ts')
const base = 'https://artsandculture.google.com/streetview/x/zQEC7KIv69LFug'
await check('fromArtsLink citește panorama, direcția și varianta împachetată „CAIS”', async () => {
  const plain = fromArtsLink(`${base}?sv_lng=26.08&sv_lat=44.42&sv_h=94.72&sv_p=-4.15&sv_pid=2yqLqyAzT6SFvYy_IOh52A&sv_z=0.30l`)
  expect(plain.pano === '2yqLqyAzT6SFvYy_IOh52A' && plain.heading === 94.72 && plain.pitch === -4.15, JSON.stringify(plain))
  const wrapped = fromArtsLink(`${base}?sv_pid=CAISFnpUaG5MZzloYm1HVkJoTEJkLXV1amc%3D&sv_h=1`)
  expect(wrapped.pano === 'zThnLg9hbmGVBhLBd-uujg', `varianta CAIS a dat „${wrapped.pano}”`)
  let message = ''
  try {
    fromArtsLink('artsandculture.google.com/streetview/x')
  } catch (error) {
    message = error.message
  }
  expect(message.includes('https://'), `un link fără https:// a dat „${message}”`)
  const warn = console.warn
  console.warn = () => {}
  expect(artsView(`${base}?sv_h=1`) === undefined, 'un link fără sv_pid nu a fost respins')
  console.warn = warn
})

let failed = 0
for (const result of results) {
  console.log(`${result.ok ? '  ok  ' : ' PICAT'}  ${result.name}${result.ok ? '' : ` — ${result.detail}`}`)
  if (!result.ok) failed += 1
}
console.log(`\n${results.length - failed} din ${results.length} verificări au trecut.`)
process.exit(failed === 0 ? 0 : 1)
