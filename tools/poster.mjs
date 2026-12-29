// Makes public/img/duck.webp, the picture phones show while the real duck loads, by photographing the real one.
//   npm i --no-save puppeteer-core sharp && npm run build && npm run preview     (leave it running)
//   node tools/poster.mjs            then compare the printed shares with .poster in src/styles.css
import puppeteer from 'puppeteer-core'
import sharp from 'sharp'

const [, , url = 'http://localhost:4173/', to = 'public/img/duck.webp'] = process.argv, H = 844, D = 3
const browser = await puppeteer.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist'] }), page = await browser.newPage()
await page.setViewport({ width: 700, height: H, isMobile: true, hasTouch: true, deviceScaleFactor: D })
await page.goto(url); await page.waitForSelector('.duck-landed'); await new Promise((r) => setTimeout(r, 3500))
await page.addStyleTag({ content: 'html, body { background: transparent !important } #page, .nav, .cover { visibility: hidden !important }' }); await new Promise((r) => setTimeout(r, 300))
const shot = await page.screenshot({ omitBackground: true, captureBeyondViewport: false }); await browser.close()

const { data, info } = await sharp(shot).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); let x0 = Infinity, y0 = Infinity, x1 = 0, y1 = 0
for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) if (data[(y * info.width + x) * 4 + 3] > 3) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
const width = x1 - x0 + 1, height = y1 - y0 + 1, share = (v) => (v / height).toFixed(4)
await sharp(shot).extract({ left: x0, top: y0, width, height }).resize({ height: 660 }).webp({ quality: 72, alphaQuality: 70, effort: 6 }).toFile(to)
console.log(`left: calc(50% - ${share(info.width / 2 - x0)} * var(--tall)); background-size: calc(${share(width)} * var(--tall)) 100%`)
