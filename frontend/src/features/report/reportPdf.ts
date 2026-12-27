import { jsPDF } from 'jspdf'
import type { I18n } from '../../i18n'
import boldFont from './fonts/manrope-bold.ttf?url'
import regularFont from './fonts/manrope-regular.ttf?url'
import {
  isBarChart,
  isNumbered,
  labelStep,
  peakIndex,
  type BarChart,
  type FigureChart,
} from './reportCharts'
import { drawFigure, figureTextSize, type FigureColor } from './drawFigure'
import { splitFindings, type ReportContent, type ReportFinding } from './reportContent'

// Kâğıt her temada beyazdır. Renkler tokens.css dosyasındaki `.paper` ile aynıdır.
const colors = {
  ink: '#252927',
  muted: '#5d655e',
  line: '#dfe4de',
  accent: '#22634c',
  accentLight: '#e4efe7',
  cover: '#204c38',
  coverMuted: '#cfe3d7',
  white: '#ffffff',
  fill: '#368f68',
  mark: '#204c38',
  rest: '#b8c3be',
  surface: '#f5f7f3',
  attention: '#c77b2b',
}
// Grafiklerin tokens.css içindeki adlarla kullandığı renkler.
const figureColors: Record<FigureColor, string> = {
  ink: colors.ink,
  muted: colors.muted,
  line: colors.line,
  'line-active': '#8fa39a',
  'green-light': colors.accentLight,
  'chart-fill': colors.fill,
  outlier: colors.attention,
  'category-1': '#1f7a55',
  'category-2': '#3f7fc4',
  'category-3': '#bd8018',
  'category-4': '#8a63c7',
  'category-5': '#cf5a3c',
  'category-6': '#00959e',
  'category-7': '#9a7d14',
  'category-rest': colors.rest,
}
// A4, nokta (1/72 inç) ile.
const page = { width: 595.28, height: 841.89, side: 48, top: 48, bottom: 56 }
const width = page.width - 2 * page.side
const pageSpace = page.height - page.top - page.bottom
const lineHeight = 1.5
/** Kartın iç boşluğu ve köşesi. */
const inset = 14
const radius = 8
const family = 'Manrope'

type Weight = 'normal' | 'bold'
interface TextStyle {
  size: number
  weight: Weight
  color: string
}
const styles = {
  brand: { size: 10, weight: 'bold', color: colors.coverMuted },
  title: { size: 24, weight: 'bold', color: colors.white },
  subtitle: { size: 10, weight: 'normal', color: colors.coverMuted },
  section: { size: 14, weight: 'bold', color: colors.ink },
  item: { size: 11, weight: 'bold', color: colors.ink },
  body: { size: 10, weight: 'normal', color: colors.muted },
  scope: { size: 9, weight: 'bold', color: colors.accent },
  figure: { size: 20, weight: 'bold', color: colors.ink },
  number: { size: 9, weight: 'bold', color: colors.accent },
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

  return { write, wrap, clip, measure }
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
  const text = (value: string, style: TextStyle, left = 0, limit = width - left): Row[] =>
    pen.wrap(value, style, limit).map((line) => ({
      height: style.size * lineHeight,
      draw: (top) => pen.write(line, page.side + left, top + style.size * 1.1, style),
    }))
  const inCard = (value: string, style: TextStyle, left = inset) =>
    text(value, style, left, width - left - inset)

  const next = () => {
    doc.addPage()
    y = page.top
  }
  const heightOf = (rows: Row[]) => rows.reduce((sum, row) => sum + row.height, 0)

  /** Başlık ile kartı ayırmadan yerleştirir. Sığmayan kart sonraki sayfaya geçer. */
  function place(heading: Row[], card: Row[]) {
    const rows = [space(11), ...card, space(11)]
    const height = heightOf(rows)
    const before = heightOf(heading)
    const left = page.height - page.bottom - y
    const whole = before + height <= pageSpace
    // Tek sayfaya sığmayan uzun not, satırların arasından bölünür.
    if (before + height > left && (whole || left < pageSpace / 4)) next()
    for (const row of heading) {
      row.draw(y)
      y += row.height
    }
    doc.setDrawColor(colors.line).setLineWidth(0.75)
    if (whole) doc.roundedRect(page.side, y, width, height, radius, radius, 'S')
    for (const row of rows) {
      if (y + row.height > page.height - page.bottom) next()
      if (!whole) {
        // Bölünen kartın yalnızca yan çizgileri vardır.
        doc.setDrawColor(colors.line).setLineWidth(0.75)
        for (const x of [page.side, page.side + width]) doc.line(x, y, x, y + row.height)
      }
      row.draw(y)
      y += row.height
    }
  }

  /** Bölüm başlığı ilk kartından ayrılmaz. */
  function section(title: string, cards: Row[][], attention = false) {
    if (!cards.length) return
    const [line, ...rest] = text(title, styles.section)
    const heading: Row[] = [
      {
        height: line.height,
        draw: (top) => {
          line.draw(top)
          if (attention)
            dot(page.side + pen.measure(title, styles.section) + 11, top + line.height / 2)
        },
      },
      ...rest,
      space(6),
    ]
    cards.forEach((card, index) => place(index ? [space(8)] : heading, card))
    y += 18
  }

  function dot(x: number, middle: number) {
    doc.setFillColor(colors.attention).circle(x, middle, 3, 'F')
  }

  drawCover()
  if (content.metrics.length) drawMetrics()

  const { urgent, others } = splitFindings(content.findings)
  const findingCards = (items: ReportFinding[], first: number) =>
    items.map((item, index): Row[] => {
      const left = inset + 32
      const [title, ...rest] = inCard(item.title, styles.item, left)
      return [
        {
          height: title.height,
          draw: (top) => {
            const middle = top + title.height / 2 + 2
            doc.setFillColor(colors.accentLight).circle(page.side + inset + 10, middle, 10, 'F')
            pen.write(
              String(first + index),
              page.side + inset + 10,
              middle + 3.2,
              styles.number,
              'center',
            )
            title.draw(top)
          },
        },
        ...rest,
        ...inCard(item.text, styles.body, left),
      ]
    })
  section(t('report.urgent'), findingCards(urgent, 1), true)
  section(t('report.otherFindings'), findingCards(others, urgent.length + 1))
  section(
    t('report.charts'),
    content.charts.map((chart) => [
      ...inCard(chart.title, styles.item),
      ...(chart.caption ? inCard(chart.caption, styles.body) : []),
      !isBarChart(chart)
        ? figure(chart)
        : chart.type === 'rows'
          ? rowChart(chart)
          : barChart(chart),
    ]),
  )
  section(
    t('report.notes'),
    content.notes.map((note) => [
      ...inCard(note.title, styles.item),
      ...scopeRows(note.scope),
      ...(note.text ? inCard(note.text, styles.body) : []),
    ]),
  )

  const pages = doc.getNumberOfPages()
  for (let number = 1; number <= pages; number++) {
    doc.setPage(number)
    const line = page.height - page.bottom + 16
    doc
      .setDrawColor(colors.line)
      .setLineWidth(0.75)
      .line(page.side, line, page.side + width, line)
    const source = pen.clip(`${t('app.name')} · ${content.name}`, styles.small, width - 80)
    pen.write(source, page.side, line + 16, styles.small)
    pen.write(`${number} / ${pages}`, page.side + width, line + 16, styles.small, 'right')
  }
  return doc.output('blob')

  /** İlk sayfanın üst kenarına kadar uzanan koyu alan: logo, dosya adı ve tarih. */
  function drawCover() {
    const rows = [
      space(28),
      {
        height: 40,
        draw: (top: number) => {
          drawLogo(page.side, top, 18)
          pen.write(t('app.name'), page.side + 25, top + 12.5, styles.brand)
        },
      },
      ...text(content.name, { ...styles.title }).map((row) => ({ ...row, height: 30 })),
      space(4),
      ...text(content.subtitle, styles.subtitle),
      space(20),
    ]
    const height = heightOf(rows)
    doc.setFillColor(colors.cover).rect(0, 0, page.width, height, 'F')
    y = 0
    for (const row of rows) {
      row.draw(y)
      y += row.height
    }
    y += 26
  }

  /** `Logo.tsx` ile aynı çizim. */
  function drawLogo(x: number, top: number, size: number) {
    const unit = size / 24
    const line = (x1: number, y1: number, x2: number, y2: number) =>
      doc.line(x + x1 * unit, top + y1 * unit, x + x2 * unit, top + y2 * unit)
    doc
      .setDrawColor(colors.coverMuted)
      .setLineWidth(2.1 * unit)
      .setLineCap('round')
    doc.circle(x + 10.5 * unit, top + 10.5 * unit, 8.4 * unit, 'S')
    line(16.6, 16.6, 21.6, 21.6)
    line(7.2, 13.8, 7.2, 11.4)
    line(10.5, 13.8, 10.5, 6.8)
    line(13.8, 13.8, 13.8, 9.4)
    doc.setLineCap('butt')
  }

  function drawMetrics() {
    for (const row of [...text(t('report.summary'), styles.section), space(6)]) {
      row.draw(y)
      y += row.height
    }
    const gap = 8
    const box = (width - gap * (content.metrics.length - 1)) / content.metrics.length
    const height = 72
    content.metrics.forEach(({ label, value, caption, attention }, index) => {
      const x = page.side + index * (box + gap)
      const left = x + 12
      doc.setFillColor(colors.surface).roundedRect(x, y, box, height, radius, radius, 'F')
      pen.write(label, left, y + 19, styles.small)
      if (attention) dot(left + pen.measure(label, styles.small) + 9, y + 16)
      pen.write(value, left, y + 42, styles.figure)
      pen.write(caption, left, y + 59, styles.small)
    })
    y += height + 18
  }

  /** Notun konusu küçük bir etikettir. Etikete sığmayan uzun ad düz yazılır. */
  function scopeRows(scope: string): Row[] {
    const lines = inCard(scope, styles.scope)
    if (lines.length > 1) return lines
    const box = pen.measure(scope, styles.scope) + 14
    if (box > width - 2 * inset) return lines
    return [
      {
        height: 26,
        draw: (top) => {
          doc
            .setFillColor(colors.accentLight)
            .roundedRect(page.side + inset, top + 3, box, 17, 8.5, 8.5, 'F')
          pen.write(scope, page.side + inset + 7, top + 14.7, styles.scope)
        },
      },
    ]
  }

  function barChart(chart: BarChart): Row {
    const { bars, edges, adjacent } = chart
    const plot = 96
    const top = 22
    const origin = page.side + inset
    const span = width - 2 * inset
    return {
      height: top + plot + 18,
      draw: (start) => {
        const base = start + top + plot
        const peak = peakIndex(chart)
        const step = labelStep(chart)
        const slot = span / bars.length
        const gap = adjacent ? 1.5 : slot * 0.38
        bars.forEach(({ count, label, written }, index) => {
          const height = (plot * count) / bars[peak].count
          const x = origin + index * slot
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
          .line(origin, base, origin + span, base)
        if (edges) {
          pen.write(edges[0], origin, base + 13, styles.small)
          pen.write(edges[1], origin + span, base + 13, styles.small, 'right')
        }
      },
    }
  }

  /** Önizlemedeki şekillerin aynısı. */
  function figure(chart: FigureChart): Row {
    const { size } = styles.small
    const { shapes, height } = drawFigure(chart, {
      width: width - 2 * inset,
      size,
      measure: (value, style) =>
        pen.measure(value, {
          ...(style === 'small' ? styles.small : styles.peak),
          size: size * figureTextSize[style],
        }),
    })
    const top = 10
    return {
      height: top + height,
      draw: (start) => {
        const left = page.side + inset
        const down = start + top
        const path = (points: [number, number][], mode: 'F' | 'S') => {
          const steps = points.slice(1).map(([x, y], i) => [x - points[i][0], y - points[i][1]])
          doc.lines(steps, left + points[0][0], down + points[0][1], [1, 1], mode, mode === 'F')
        }
        for (const shape of shapes) {
          const color = figureColors[shape.color]
          switch (shape.type) {
            case 'rect':
              doc
                .setFillColor(color)
                .roundedRect(
                  left + shape.x,
                  down + shape.y,
                  shape.width,
                  shape.height,
                  Math.min(shape.radius, shape.width / 2),
                  Math.min(shape.radius, shape.width / 2),
                  'F',
                )
              break
            case 'circle':
              doc.setFillColor(color).circle(left + shape.x, down + shape.y, shape.radius, 'F')
              break
            case 'area':
              doc.setFillColor(color)
              path(shape.points, 'F')
              break
            case 'line':
              doc.setDrawColor(color).setLineWidth(shape.width)
              doc.setLineDashPattern(shape.dashed ? [size * 0.3, size * 0.3] : [], 0)
              path(shape.points, 'S')
              doc.setLineDashPattern([], 0)
              break
            case 'text':
              pen.write(
                clean(shape.value),
                left + shape.x,
                down + shape.y,
                {
                  size: size * figureTextSize[shape.style],
                  weight: shape.style === 'small' ? 'normal' : 'bold',
                  color,
                },
                shape.align,
              )
          }
        }
      },
    }
  }

  function rowChart(chart: BarChart): Row {
    const { bars } = chart
    const step = 20
    const span = width - 2 * inset
    const names = span * 0.28
    const numbers = span * 0.2
    const track = span - names - numbers - 20
    return {
      height: 10 + bars.length * step - 6,
      draw: (start) => {
        const peak = bars[peakIndex(chart)].count
        const origin = page.side + inset
        bars.forEach(({ label, count, written, rest }, index) => {
          const baseline = start + 10 + index * step + 10
          const x = origin + names + 10
          pen.write(pen.clip(label, styles.body, names), origin, baseline, styles.body)
          doc.setFillColor(colors.surface).roundedRect(x, baseline - 8.5, track, 10, 3, 3, 'F')
          const length = Math.max(1, (track * count) / peak)
          const corner = Math.min(3, length / 2)
          doc
            .setFillColor(rest ? colors.rest : colors.fill)
            .roundedRect(x, baseline - 8.5, length, 10, corner, corner, 'F')
          pen.write(written, x + track + 10, baseline, styles.peak)
        })
      },
    }
  }
}
