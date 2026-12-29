// Rebuilds the "wall of pages" pictures of the ebook in src/images. Run for a new edition:
//   node scripts/generate-ebook-wall.mjs <folder with p001.jpg, p129.jpg...>
// The folder stays out of the repository: those pages are large enough to read, and the ebook is for sale.
// In the pictures a page is 164px wide at most, too small for its text.
import sharp from 'sharp'

const [folder] = process.argv.slice(2)
if (!folder) throw new Error('Usage: node scripts/generate-ebook-wall.mjs <folder with the page images>')

// One unit is a fourteenth of a page's width. Rendered twice too large, then reduced, for clean edges.
const UNIT = 32
const PAGE = { width: 14, height: 14 * 1.415, radius: 0.7 }
const COLUMN = 15.2
const ROW = 21.2
const ANGLE = 12
const WALL = 100
// Page numbers of the 2025 edition, column by column. The cover (001) is in the second one.
const COLUMNS = [
  ['055', '129', '023'],
  ['137', '001', '070'],
  ['102', '147', '017'],
  ['120', '100', '033']
]
const px = (units) => Math.round(units * UNIT)

const pageWidth = px(PAGE.width)
const pageHeight = px(PAGE.height)
const box = `width="${pageWidth}" height="${pageHeight}" rx="${px(PAGE.radius)}"`
const svg = (width, height, content) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${content}</svg>`)

async function page(number) {
  return sharp(`${folder}/p${number}.jpg`)
    .resize(pageWidth, pageHeight, { fit: 'cover' })
    .composite([
      // A thin edge keeps white pages distinct from a light card.
      { input: svg(pageWidth, pageHeight, `<rect ${box} fill="none" stroke="#1c1917" stroke-opacity=".22" stroke-width="${UNIT / 4}"/>`) },
      { input: svg(pageWidth, pageHeight, `<rect ${box}/>`), blend: 'dest-in' }
    ])
    .png()
    .toBuffer()
}

/** `rows` is how many pages each column keeps, `area` the part of the tilted wall to cut out, from its center. */
async function wall(name, { columns = 4, rows = 3, area, width }) {
  const places = COLUMNS.slice(0, columns).flatMap((numbers, column) =>
    numbers.slice(0, rows).map((number, row) => ({
      number,
      left: px(WALL / 2 - 30 + column * COLUMN),
      top: px(WALL / 2 - 30 + row * ROW - (column % 2 ? 8 : 0))
    }))
  )
  const shadows = places.map(({ left, top }) => `<rect x="${left}" y="${top + UNIT / 2}" ${box}/>`).join('')
  const flat = await sharp(svg(px(WALL), px(WALL), `<g fill="#000" fill-opacity=".35">${shadows}</g>`))
    .blur(UNIT * 0.6)
    .composite(await Promise.all(places.map(async ({ number, left, top }) => ({ input: await page(number), left, top }))))
    .png()
    .toBuffer()
  const tilted = await sharp(flat).rotate(ANGLE, { background: '#0000' }).png().toBuffer({ resolveWithObject: true })
  const cut = await sharp(tilted.data)
    .extract({
      left: Math.round(tilted.info.width / 2 + area.left * UNIT),
      top: Math.round(tilted.info.height / 2 + area.top * UNIT),
      width: px(area.width),
      height: px(area.height)
    })
    .png()
    .toBuffer()
  const { size, height } = await sharp(cut).resize({ width }).webp({ quality: 92, alphaQuality: 90, effort: 6 }).toFile(`src/images/${name}.webp`)
  console.log(`${name}: ${width}x${height}, ${Math.round(size / 1024)} KB`)
}

await Promise.all([
  // Beside a text, running off the top, right and bottom of the card.
  wall('ebook-wall-right', { area: { left: -39, top: -25, width: 57, height: 53 }, width: 660 }),
  // Above a text, running off the top and the sides. The cover is whole, on the last row.
  wall('ebook-wall-top', { rows: 2, area: { left: -29, top: -23, width: 53, height: 38 }, width: 620 }),
  // Beside the free excerpt form, running off the top, left and bottom.
  wall('ebook-wall-left', { columns: 3, area: { left: -19, top: -29, width: 40, height: 56 }, width: 460 })
])
