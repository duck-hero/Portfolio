// Runs after `vite build`: writes the finished page into index.html and tells the browser what to fetch first.
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { build } from 'vite'

const PHONE = '(hover: none) and (pointer: coarse)', temp = 'node_modules/.prerender'
await build({ logLevel: 'error', build: { ssr: 'src/prerender.tsx', outDir: temp, emptyOutDir: true, copyPublicDir: false } })
const { html } = await import(`../${temp}/prerender.js`)

const files = JSON.parse(readFileSync('dist/.vite/manifest.json', 'utf8')), entry = files['index.html'], stage = files['src/three/stage.ts']
const font = (name) => Object.values(files).flatMap((f) => [f.file, ...(f.assets ?? [])]).find((f) => f.includes(name) && f.endsWith('.woff2'))
const css = entry.css.map((f) => readFileSync(`dist/${f}`, 'utf8')).join('')
const chunks = [stage.file, ...(stage.imports ?? []).filter((k) => k !== 'index.html').map((k) => files[k].file)]

const head = [
  `<link rel="preload" href="/img/duck.webp" as="image" media="${PHONE} and (max-aspect-ratio: 85/100)" fetchpriority="high" />`,
  ...['phudu-latin-wght', 'phudu-vietnamese-wght'].map((n) => `<link rel="preload" href="/${font(n)}" as="font" type="font/woff2" crossorigin />`),
  `<style>${css}</style>`,
  // the 3D part: fetched early but behind the text, and not at all on a phone that is saving data (src/App.tsx skips it there too)
  `<script>(function(){var m=matchMedia('${PHONE}').matches,c=navigator.connection;if(m&&c&&c.saveData)return;function l(r,h){var e=document.createElement('link');e.rel=r;e.href=h;e.crossOrigin='';e.fetchPriority='low';if(r=='preload')e.as='fetch';document.head.append(e)}${chunks.map((f) => `l('modulepreload','/${f}');`).join('')}l('preload',m?'/models/duck-lite.glb':'/models/duck.glb')})()</script>`,
].join('\n    ')

let page = readFileSync('dist/index.html', 'utf8').replace(/\s*<link rel="stylesheet"[^>]*>/g, '')
page = page.replace('</head>', () => `  ${head}\n  </head>`).replace('<div id="root"></div>', () => `<div id="root">${html()}</div>`)
if (!page.includes('id="hero"') || !page.includes('<style>')) throw new Error('prerender: the page was not written')
writeFileSync('dist/index.html', page)
rmSync('dist/.vite', { recursive: true }); rmSync(temp, { recursive: true })
console.log(`prerendered index.html, ${(page.length / 1024).toFixed(1)} kB`)
