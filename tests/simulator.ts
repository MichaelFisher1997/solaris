import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ['--enable-unsafe-swiftshader'],
})
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
const errors: string[] = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text())
})
await mkdir('test-results', { recursive: true })
await page.route('http://solaris.test/**', (route) => {
  const path = new URL(route.request().url()).pathname
  return route.fulfill({ path: join('dist', path === '/' ? 'index.html' : path) })
})
const button = (name: string) => page.getByRole('button', { name, exact: true })
const click = (name: string) => button(name).click()
const snap = async (name: string) => {
  await page.evaluate(async () => {
    await document.fonts.ready
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  })
  await page.screenshot({ path: `test-results/${name}.png` })
  assert.deepEqual(errors, [])
}
try {
  page.setDefaultTimeout(10000)
  await page.goto('http://solaris.test/')
  await page.waitForFunction(() => !!performance.getEntriesByName('http://solaris.test/maps/sky.webp').length)
  await click('Pause')
  await page.mouse.move(1, 1)
  await snap('atlas')
  assert.equal(await page.locator('.pin:visible').count(), 9)
  for (const [width, height] of [
    [1024, 768],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height })
    await snap('atlas-' + width)
    assert.equal(await page.locator('.pin:visible').count(), 9)
    console.log(width, 'visible labels:', await page.locator('.pin:visible').allTextContents())
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await click('Fly to')
  await page.getByText(/Tracking Earth/).waitFor()
  await snap('earth')
  await click('Lock this side')
  assert.equal(await button('Lock this side').getAttribute('aria-pressed'), 'true')
  await page.setViewportSize({ width: 390, height: 844 })
  await snap('side-lock-mobile')
  await page.keyboard.press('l')
  assert.equal(await button('Lock this side').getAttribute('aria-pressed'), 'false')
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.keyboard.press('l')
  await snap('side-lock')
  await click('Saturn')
  await page.getByText(/Tracking Saturn/).waitFor()
  assert.equal(await button('Lock this side').getAttribute('aria-pressed'), 'false')
  await page.mouse.move(1, 1)
  await snap('saturn')
  console.log('Map, Earth approach and Saturn tracking rendered without WebGL errors.')
  await click('System map')
  await click('Time speed')
  await click('1 day / sec')
  await click('Reverse time')
  const before = await button('Simulation date').textContent()
  await page.waitForFunction((text) => document.querySelector('.date')!.textContent !== text, before)
  await click('Pause')
  await click('Layers')
  await page.getByRole('switch', { name: 'Orbital trails' }).click()
  await click('Close panel')
  await click('Discover')
  await click('Solar eclipses')
  await page.locator('.panel .object').first().click()
  await snap('eclipse')
  await click('Earth details')
  await click('Compare sizes')
  await page.getByLabel('Body 2').selectOption('Mars')
  await snap('compare')
  await click('Close panel')
  await click('Search objects')
  await page.getByRole('searchbox').fill('Europa')
  await page.locator('.object').click()
  await page.getByText(/Tracking Europa/).waitFor()
  await page.keyboard.press('Escape')
  await page.getByText(/Free flight/).waitFor()
  await page.keyboard.press('m')
  await button('Atlas').waitFor()
  await snap('return')
  console.log('Passed: clock, layers, eclipse, comparison, moon search, free flight and map return.')
  await click('Simulation date')
  await click('Opening view')
  await click('Explorer')
  await snap('explorer')
  await click('Lock on')
  await page.getByText(/Tracking Earth/).waitFor()
  await click('Realism')
  await snap('realism')
  assert.equal(await page.locator('.pin:visible').count(), 0)
  await click('Unlock')
  await page.keyboard.down('w')
  await page.getByText(/Free flight/).waitFor()
  await page.keyboard.up('w')
  await click('System map')
  await click('Sun')
  await click('Fly to')
  await page.getByText(/Tracking Sun/).waitFor()
  await snap('sun')
  await click('Discover')
  await click('Light from the Sun')
  await page.getByText(/Light travel/).waitFor()
  await snap('pulse')
  await click('End activity')
  await click('Discover')
  await click('Grand tour')
  await page.getByText(/Grand tour.*1/).waitFor()
  await click('End activity')
  await click('Discover')
  await click('Observatory mode')
  await click('Show interface')
  await click('System map')
  await snap('final')
  console.log(
    'Passed: true distances, lock-on, realism, solar close-up, light pulse, grand tour and observatory.',
  )
} finally {
  if (errors.length) console.error(errors)
  await browser.close()
}
