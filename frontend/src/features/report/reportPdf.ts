import { jsPDF } from 'jspdf'
import type { I18n } from '../../i18n'
import boldFont from './fonts/manrope-bold.ttf?url'
import regularFont from './fonts/manrope-regular.ttf?url'
import { isNumbered, labelStep, peakIndex, type ReportChart } from './reportCharts'
import { splitFindings, type ReportContent, type ReportFinding } from './reportContent'

// Kâğıt her temada beyazdır. Renkler tokens.css dosyasındaki `.paper` ile aynıdır.
const colors = {
  ink: '#252927',
  muted: '#5d655e',
  line: '#dfe4de',
  accent: '#22634c',
  fill: '#368f68',
  mark: '#204c38',
  rest: '#b8c3be',
  surface: '#f5f7f3',
  attention: '#c77b2b',
}
// A4, nokta (1/72 inç) ile.
const page = { width: 595.28, height: 841.89, side: 48, top: 48, bottom: 56 }
const width = page.width - 2 * page.side
const pageSpace = page.height - page.top - page.bottom
const lineHeight = 1.5
const family = 'Manrope'

type Weight = 'normal' | 'bold'
interface TextStyle {
  size: number
  weight: Weight
  color: string
}
const styles = {
  title: { size: 20, weight: 'bold', color: colors.ink },
  section: { size: 13, weight: 'bold', color: colors.ink },
  item: { size: 11, weight: 'bold', color: colors.ink },
  body: { size: 10, weight: 'normal', color: colors.muted },
  scope: { size: 9, weight: 'bold', color: colors.accent },
  figure: { size: 16, weight: 'bold', color: colors.ink },
  small: { size: 8.5, weight: 'normal', color: colors.muted },
  peak: { size: 8.5, weight: 'bold', color: colors.ink },
} satisfies Record<string, TextStyle>

/** Bölünmeyen en küçük parça: bir yazı satırı veya bir grafik. */
interface Row {
  height: number
  draw: (y: number) => void
}

let fonts: Promise<Record<Weight, string>> | undefined

async function readFont(url: string) {
  const response = await fetch(url)
  if (!response.ok) throw new Error('Font could not be loaded.')
  const bytes = new Uint8Array(await response.arrayBuffer())
  let text = ''
  for (let start = 0; start < bytes.length; start += 8192)
    text += String.fromCharCode(...bytes.subarray(start, start + 8192))
  return text
}

/** Yazı tiplerini bir kez indirir. İndirilemezse sonraki deneme baştan başlar. */
export function loadFonts() {
  fonts ??= Promise.all([readFont(regularFont), readFont(boldFont)]).then(
    ([normal, bold]) => ({ normal, bold }),
    (reason: unknown) => {
      fonts = undefined
      throw reason
    },
  )
  return fonts
}

/** Yazı ölçme ve çizme. Yazı tipinde olmayan işaretler (emoji gibi) resim olarak eklenir. */
function createPen(doc: jsPDF) {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d')
  const known = new Map<string, boolean>()

  function isKnown(letter: string) {
    let result = known.get(letter)
    if (result === undefined) {
      const { metadata } = doc.setFont(family, 'normal').getFont() as unknown as {
        metadata: { characterToGlyph: (code: number) => number | undefined }
      }
      result = Boolean(metadata.characterToGlyph(letter.codePointAt(0)!))
      known.set(letter, result)
    }
    return result
  }

  /** Art arda gelen bilinmeyen harfler, aralarındaki boşluklarla tek parçadır. */
  function split(text: string) {
    const parts: { text: string; known: boolean }[] = []
    for (const letter of text) {
      const last = parts.at(-1)
      const same = isKnown(letter)
      if (last?.known === same) last.text += letter
      else if (same && letter === ' ' && last) last.text += letter
      else parts.push({ text: letter, known: same })
    }
    // Resmin sonunda kalan boşluk yeniden yazıya geçer.
    return parts.flatMap((part) => {
      if (part.known) return [part]
      const trimmed = part.text.trimEnd()
      const space = part.text.slice(trimmed.length)
      return [{ ...part, text: trimmed }, ...(space ? [{ text: space, known: true }] : [])]
    })
  }

  const canvasFont = ({ weight, size }: TextStyle, scale = 1) =>
    `${weight} ${size * scale}px ${family}, system-ui, sans-serif`

  function measurePart(part: { text: string; known: boolean }, style: TextStyle) {
    if (part.known)
      return doc.setFont(family, style.weight).setFontSize(style.size).getTextWidth(part.text)
    if (!context) return 0
    context.font = canvasFont(style)
    return context.measureText(part.text).width
  }
  const measure = (text: string, style: TextStyle) =>
    split(text).reduce((sum, part) => sum + measurePart(part, style), 0)

  function drawImage(text: string, x: number, baseline: number, style: TextStyle) {
    if (!context) return
    const scale = 4
    const partWidth = measurePart({ text, known: false }, style)
    canvas.width = Math.max(1, Math.ceil(partWidth * scale))
    canvas.height = Math.ceil(style.size * lineHeight * scale)
    context.font = canvasFont(style, scale)
    context.fillStyle = style.color
    context.fillText(text, 0, style.size * 1.1 * scale)
    doc.addImage(
      canvas,
      'PNG',
      x,
      baseline - style.size * 1.1,
      canvas.width / scale,
      canvas.height / scale,
    )
  }

  function write(
    text: string,
    x: number,
    baseline: number,
    style: TextStyle,
    align: 'left' | 'center' | 'right' = 'left',
  ) {
    const parts = split(text)
    const widths = parts.map((part) => measurePart(part, style))
    const total = widths.reduce((sum, value) => sum + value, 0)
    let left = x - (align === 'left' ? 0 : align === 'center' ? total / 2 : total)
    parts.forEach((part, index) => {
      if (part.known)
        doc
          .setFont(family, style.weight)
          .setFontSize(style.size)
          .setTextColor(style.color)
          .text(part.text, left, baseline)
      else drawImage(part.text, left, baseline, style)
      left += widths[index]
    })
  }

  function wrap(text: string, style: TextStyle, limit: number) {
    const fits = (value: string) => measure(value, style) <= limit
    const lines: string[] = []
    for (const paragraph of clean(text).split('\n')) {
      let line = ''
      for (const word of paragraph.split(/(?<= )(?! )/)) {
        if (fits((line + word).trimEnd())) {
          line += word
          continue
        }
        if (line) lines.push(line.trimEnd())
        line = ''
        if (fits(word.trimEnd())) {
          line = word
          continue
        }
        // Satıra sığmayan tek kelime harf harf bölünür.
        for (const letter of word) {
          if (line && !fits(line + letter)) {
            lines.push(line)
            line = ''
          }
          line += letter
        }
      }
      lines.push(line.trimEnd())
    }
    return lines
  }

  /** Metni tek satıra sığdırır, sığmayan kısmın yerine üç nokta koyar. */
  function clip(text: string, style: TextStyle, limit: number) {
    const letters = Array.from(clean(text).replaceAll('\n', ' '))
    if (measure(letters.join(''), style) <= limit) return letters.join('')
    while (letters.length && measure(letters.join('') + '…', style) > limit) letters.pop()
    return letters.join('') + '…'
  }

  return { write, wrap, clip }
}

/** Görünmeyen denetim karakterleri kutu gibi çizilmesin. */
const clean = (text: string) =>
  text
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(/[^\S\n]/g, ' ')
    .replace(/[^\P{Cc}\n]/gu, '')

/** Raporu A4 sayfalara çizer. Bulgu, grafik ve notlar bir sayfaya sığıyorsa bölünmez. */
export async function createReportPdf(
  content: ReportContent,
  { t, language }: Pick<I18n, 't' | 'language'>,
) {
  const sources = await loadFonts()
  const doc = new jsPDF({ unit: 'pt', format: 'a4', compress: true })
  for (const weight of ['normal', 'bold'] as const) {
    doc.addFileToVFS(`${family}-${weight}.ttf`, sources[weight])
    doc.addFont(`${family}-${weight}.ttf`, family, weight)
  }
  doc.setProperties({ title: content.name })
  doc.setLanguage(language)
  const pen = createPen(doc)
  let y = page.top

  const space = (height: number): Row => ({ height, draw: () => {} })
  const text = (value: string, style: TextStyle, inset = 0): Row[] =>
    pen.wrap(value, style, width - 2 * inset).map((line) => ({
      height: style.size * lineHeight,
      draw: (top) => pen.write(line, page.side + inset, top + style.size * 1.1, style),
    }))
  const findingRows = (item: ReportFinding, inset = 0) => [
    ...text(item.title, styles.item, inset),
    ...text(item.text, styles.body, inset),
  ]
  /** Satırların arkasına zemin çizer. Sayfa satır arasından bölünse de zemin kesilmez. */
  const shaded = (rows: Row[]): Row[] =>
    rows.map(({ height, draw }) => ({
      height,
      draw: (top) => {
        doc.setFillColor(colors.surface).rect(page.side, top, width, height + 0.5, 'F')
        draw(top)
      },
    }))

  /** İlk satırın başına dikkat noktası koyar. */
  const marked = ([first, ...rest]: Row[], inset: number): Row[] => [
    {
      height: first.height,
      draw: (top) => {
        first.draw(top)
        doc
          .setFillColor(colors.attention)
          .circle(page.side + inset + 3.5, top + first.height / 2, 3.5, 'F')
      },
    },
    ...rest,
  ]

  function place(rows: Row[]) {
    const height = rows.reduce((sum, row) => sum + row.height, 0)
    const left = page.height - page.bottom - y
    const next = () => {
      doc.addPage()
      y = page.top
    }
    // Tek sayfaya sığmayan uzun not, satırların arasından bölünür.
    if (height > left && (height <= pageSpace || left < pageSpace / 4)) next()
    for (const row of rows) {
      if (y + row.height > page.height - page.bottom) next()
      row.draw(y)
      y += row.height
    }
  }

  /** Bölüm başlığı ilk parçasından ayrılmaz. */
  function section(title: string, blocks: Row[][]) {
    if (!blocks.length) return
    const heading: Row[] = [
      ...text(title, styles.section),
      {
        height: 6,
        draw: (top) =>
          doc
            .setDrawColor(colors.line)
            .setLineWidth(0.75)
            .line(page.side, top + 4, page.side + width, top + 4),
      },
    ]
    if (y > page.top) y += 10
    blocks.forEach((block, index) =>
      place([...(index ? [] : heading), space(index ? 12 : 8), ...block]),
    )
    y += 10
  }

  place([...text(content.name, styles.title), ...text(content.subtitle, styles.body)])
  y += 8

  if (content.metrics.length)
    section(t('report.summary'), [
      [
        {
          height: 40,
          draw: (top) =>
            content.metrics.forEach(({ label, value }, index) => {
              const x = page.side + (index * width) / content.metrics.length
              pen.write(label, x, top + 10, styles.body)
              pen.write(value, x, top + 30, styles.figure)
            }),
        },
      ],
    ])
  const { urgent, others } = splitFindings(content.findings)
  if (urgent.length) {
    const inset = 16
    y += 10
    place(
      shaded([
        space(12),
        ...marked(text(t('report.urgent'), styles.section, inset + 14), inset),
        ...urgent.flatMap((item) => [space(8), ...findingRows(item, inset)]),
        space(14),
      ]),
    )
    y += 10
  }
  section(
    t('report.otherFindings'),
    others.map((item) => findingRows(item)),
  )
  section(
    t('report.charts'),
    content.charts.map((chart) => [
      ...text(chart.title, styles.item),
      ...(chart.caption ? text(chart.caption, styles.body) : []),
      chart.type === 'rows' ? rowChart(chart) : barChart(chart),
    ]),
  )
  section(
    t('report.notes'),
    content.notes.map((note) => [
      ...text(note.title, styles.item),
      ...text(note.scope, styles.scope),
      ...(note.text ? text(note.text, styles.body) : []),
    ]),
  )

  const pages = doc.getNumberOfPages()
  for (let number = 1; number <= pages; number++) {
    doc.setPage(number)
    pen.write(
      `${number} / ${pages}`,
      page.side + width,
      page.height - page.bottom / 2,
      styles.small,
      'right',
    )
  }
  return doc.output('blob')

  function barChart(chart: ReportChart): Row {
    const { bars, edges, adjacent } = chart
    const plot = 84
    const top = 16
    return {
      height: top + plot + 18,
      draw: (start) => {
        const base = start + top + plot
        const peak = peakIndex(chart)
        const step = labelStep(chart)
        const slot = width / bars.length
        const gap = adjacent ? 1.5 : slot * 0.38
        bars.forEach(({ count, label, written }, index) => {
          const height = (plot * count) / bars[peak].count
          const x = page.side + index * slot
          if (count)
            doc
              .setFillColor(index === peak ? colors.mark : colors.fill)
              .rect(x + gap / 2, base - height, slot - gap, height, 'F')
          if (isNumbered(chart, index))
            pen.write(written, x + slot / 2, base - height - 4, styles.peak, 'center')
          if (!edges && index % step === 0)
            pen.write(
              pen.clip(label, styles.small, slot * step),
              x + slot / 2,
              base + 13,
              styles.small,
              'center',
            )
        })
        doc
          .setDrawColor(colors.muted)
          .setLineWidth(0.75)
          .line(page.side, base, page.side + width, base)
        if (edges) {
          pen.write(edges[0], page.side, base + 13, styles.small)
          pen.write(edges[1], page.side + width, base + 13, styles.small, 'right')
        }
      },
    }
  }

  function rowChart(chart: ReportChart): Row {
    const { bars } = chart
    const step = 18
    const names = width * 0.32
    const track = width * 0.5
    return {
      height: 6 + bars.length * step,
      draw: (start) => {
        const peak = bars[peakIndex(chart)].count
        bars.forEach(({ label, count, written, rest }, index) => {
          const baseline = start + 6 + index * step + 10
          const x = page.side + names + 8
          const length = (track * count) / peak
          pen.write(pen.clip(label, styles.body, names), page.side, baseline, styles.body)
          doc.setFillColor(rest ? colors.rest : colors.fill).rect(x, baseline - 8, length, 10, 'F')
          pen.write(written, x + length + 6, baseline, styles.peak)
        })
      },
    }
  }
}
