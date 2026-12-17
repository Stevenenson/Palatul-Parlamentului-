// Screenshots of the construction room at each stage, on desktop and on a phone.
//   node scripts/site-shots.mjs <out-dir>
import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { launchBrowser, openTour, startSite, waitForCamera } from './lib/site.mjs'

const out = process.argv[2] ?? 'review/shots/constructia'
await mkdir(out, { recursive: true })
const site = await startSite()
const browser = await launchBrowser()
const problems = []
try {
  for (const vp of [
    { name: 'desktop', width: 1440, height: 900 },
    { name: 'mobil', width: 390, height: 844, scale: 2, mobile: true },
  ]) {
    const { context, page, errors } = await openTour(browser, site.url, vp)
    await page.evaluate(() => window.__tour.setSnap(false))
    const ids = await page.evaluate(() => [...document.querySelectorAll('main > section')].map((s) => s.id))
    const i = ids.indexOf('constructia')
    const tops = await page.evaluate(() => window.__tour.anchors())
    await page.evaluate((y) => window.scrollTo(0, y), tops[i])
    await waitForCamera(page)
    const extra = await page.evaluate(() => {
      const el = document.getElementById('constructia')
      return el.getBoundingClientRect().height - window.innerHeight
    })
    for (const p of [0, 1.1, 2.1, 3.1, 4, 3.7]) {
      await page.evaluate((y) => window.scrollTo(0, y), tops[i] + (extra * p) / 4)
      await page.waitForTimeout(900)
      await page.screenshot({ path: path.join(out, `${vp.name}-${String(p).replace('.', '_')}.png`) })
    }
    for (const e of errors) problems.push(`${vp.name}: ${e}`)
    await context.close()
  }
} finally {
  await browser.close()
  await site.close?.()
}
if (problems.length) console.log(problems.join('\n'))
console.log('done')
