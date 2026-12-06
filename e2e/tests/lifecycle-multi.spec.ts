import { PNG } from 'pngjs'
import { expect, test, FIXTURE } from '../helpers'

interface LayerStats {
  magenta: number
  green: number
  cyan: number
  orange: number
  opaque: number
}

interface LayerReport {
  host: string
  webgl: boolean
  drawn: boolean
  display: string
  rect: { x: number; y: number; width: number; height: number }
  canvas: { width: number; height: number }
  stats: LayerStats
}

interface AlignmentLine {
  host: string
  lineCount: number
  outside: number
}

interface CopyCheck {
  host: string
  ok: boolean
  mismatchedPixels: number
}

interface DomReport {
  hosts: Array<{ id: string; styleAttribute: string | null; isolation: string; layerDivs: number; canvases: number }>
  totalCanvases: number
  rootData: string | null
  selectedMarked: number
  adoptedSheets: number
}

interface MultiApi {
  crossSelect(): number
  singleSelect(): number
  choose(which: 'old' | 'new'): Promise<void>
  loseRestore(): Promise<{ lostDuring: boolean; lostAfter: boolean }>
  layerReports(): LayerReport[]
  alignment(): AlignmentLine[]
  copyPixelCheck(): CopyCheck[]
  domReport(): DomReport
  destroy(): DomReport
}

declare global {
  interface Window {
    Multi: MultiApi
  }
}

test.beforeEach(async ({ page }) => {
  await page.goto(`${FIXTURE}/multi-region.html`)
  await page.waitForFunction(() => Boolean((window as unknown as { Multi?: unknown }).Multi))
  await page.waitForTimeout(500)
})

test('cross-container selection aligns both layers and copies match the atlas slots', async ({ page }) => {
  expect(await page.evaluate(() => window.Multi.crossSelect())).toBe(1)
  await page.waitForTimeout(1400)

  const reports = await page.evaluate(() => window.Multi.layerReports())
  expect(reports).toHaveLength(2)
  expect(reports.map((report) => report.host).sort()).toEqual(['article', 'sidebar'])
  expect(reports.every((report) => report.drawn && report.display !== 'none')).toBe(true)
  expect(reports.filter((report) => report.webgl)).toHaveLength(1)
  expect(reports.filter((report) => !report.webgl)).toHaveLength(1)

  const alignment = await page.evaluate(() => window.Multi.alignment())
  for (const line of alignment) {
    expect(line.lineCount).toBeGreaterThan(0)
    expect(line.outside).toBe(0)
  }

  const copy = reports.find((report) => !report.webgl)!
  expect(copy.stats.magenta).toBeGreaterThan(100)
  const equality = await page.evaluate(() => window.Multi.copyPixelCheck())
  expect(equality.every((entry) => entry.ok)).toBe(true)
})

test('switching presets fades to the new atlas without old-preset residue', async ({ page }) => {
  await page.evaluate(() => window.Multi.crossSelect())
  await page.waitForTimeout(1200)
  await page.evaluate(() => window.Multi.choose('new'))

  const reports = await page.evaluate(() => window.Multi.layerReports())
  expect(reports).toHaveLength(2)
  expect(reports.every((report) => report.drawn)).toBe(true)
  const copy = reports.find((report) => !report.webgl)!
  expect(copy.stats.cyan).toBeGreaterThan(100)
  expect(copy.stats.magenta).toBe(0)
  expect(copy.stats.green).toBe(0)
  const equality = await page.evaluate(() => window.Multi.copyPixelCheck())
  expect(equality.every((entry) => entry.ok)).toBe(true)
})

test('context loss stops drawing and restore rebuilds and realigns the copies', async ({ page }) => {
  await page.evaluate(() => window.Multi.crossSelect())
  await page.waitForTimeout(1200)
  await page.evaluate(() => window.Multi.choose('new'))

  const loss = await page.evaluate(() => window.Multi.loseRestore())
  expect(loss.lostDuring).toBe(true)
  expect(loss.lostAfter).toBe(false)
  await page.waitForTimeout(1000)

  const reports = await page.evaluate(() => window.Multi.layerReports())
  expect(reports).toHaveLength(2)
  expect(reports.every((report) => report.drawn && report.display !== 'none')).toBe(true)
  const alignment = await page.evaluate(() => window.Multi.alignment())
  expect(alignment.every((line) => line.lineCount > 0 && line.outside === 0)).toBe(true)

  const copy = reports.find((report) => !report.webgl)!
  expect(copy.stats.cyan).toBeGreaterThan(100)
  expect(copy.stats.magenta).toBe(0)
  expect(copy.stats.green).toBe(0)
  const equality = await page.evaluate(() => window.Multi.copyPixelCheck())
  expect(equality.every((entry) => entry.ok)).toBe(true)
})

test('a single-container selection keeps drawing and animating', async ({ page }) => {
  await page.evaluate(() => window.Multi.singleSelect())
  await page.waitForTimeout(1200)
  const reports = await page.evaluate(() => window.Multi.layerReports())
  expect(reports).toHaveLength(1)
  expect(reports[0]!.host).toBe('article')
  expect(reports[0]!.webgl).toBe(true)
  const alignment = await page.evaluate(() => window.Multi.alignment())
  expect(alignment[0]!.outside).toBe(0)

  const layer = page.locator('#article > div[aria-hidden="true"]')
  const first = PNG.sync.read(await layer.screenshot())
  await page.waitForTimeout(700)
  const second = PNG.sync.read(await layer.screenshot())
  let changed = 0
  for (let i = 0; i < first.data.length; i += 4) {
    if (
      Math.abs(first.data[i]! - second.data[i]!) > 18 ||
      Math.abs(first.data[i + 1]! - second.data[i + 1]!) > 18 ||
      Math.abs(first.data[i + 2]! - second.data[i + 2]!) > 18
    ) {
      changed++
    }
  }
  expect(changed / (first.data.length / 4)).toBeGreaterThan(0.02)
})

test('destroy removes every layer, canvas and isolation style', async ({ page }) => {
  await page.evaluate(() => window.Multi.crossSelect())
  await page.waitForTimeout(1200)
  const report = await page.evaluate(() => window.Multi.destroy())
  await page.waitForTimeout(200)
  const after = await page.evaluate(() => window.Multi.domReport())
  expect(after.totalCanvases).toBe(0)
  expect(after.rootData).toBeNull()
  expect(after.selectedMarked).toBe(0)
  expect(after.adoptedSheets).toBe(0)
  for (const host of after.hosts) {
    expect(host.layerDivs).toBe(0)
    expect(host.canvases).toBe(0)
    expect(host.isolation).not.toBe('isolate')
    // The engine owns the inline isolation declaration and removes it on destroy; the
    // attribute itself is either gone or left empty by the CSSOM after the property removal.
    expect(host.styleAttribute === null || host.styleAttribute === '').toBe(true)
  }
  expect(report.totalCanvases).toBe(0)
})
