import type { FigureChart, FigurePart } from './reportCharts'

type Point = [number, number]
export type TextStyle = 'small' | 'strong' | 'figure'
/** Adlar tokens.css içindeki değişkenlerdir, PDF aynı renklerin karşılığını kullanır. */
export type FigureColor =
  | 'ink'
  | 'muted'
  | 'line'
  | 'line-active'
  | 'green-light'
  | 'chart-fill'
  | 'outlier'
  | 'category-rest'
  | `category-${1 | 2 | 3 | 4 | 5 | 6 | 7}`
export type Shape =
  | { type: 'rect'; x: number; y: number; width: number; height: number; radius: number }
  | { type: 'circle'; x: number; y: number; radius: number }
  | { type: 'area'; points: Point[] }
  | { type: 'line'; points: Point[]; width: number; dashed?: boolean }
  | { type: 'text'; x: number; y: number; value: string; style: TextStyle; align: TextAlign }
type TextAlign = 'left' | 'center' | 'right'
export type ColoredShape = Shape & { color: FigureColor }

interface Paper {
  width: number
  /** Küçük yazının ölçüsü. Öbür bütün ölçüler bunun katıdır. */
  size: number
  measure: (text: string, style: TextStyle) => number
}

export const figureTextSize: Record<TextStyle, number> = { small: 1, strong: 1, figure: 2 }

/**
 * Grafiği verilen genişliğe çizilecek şekillere çevirir. Ekrandaki kâğıt (SVG) ile PDF aynı
 * şekilleri çizer, böylece ikisi birbirinden ayrılamaz.
 */
export function drawFigure(chart: FigureChart, { width, size, measure }: Paper) {
  const shapes: ColoredShape[] = []
  const add = (color: FigureColor, shape: Shape) => shapes.push({ ...shape, color })
  const text = (
    value: string,
    x: number,
    y: number,
    { style = 'small', align = 'left', color }: Partial<TextLook> = {},
  ) =>
    add(color ?? (style === 'small' ? 'muted' : 'ink'), { type: 'text', x, y, value, style, align })
  const line = (color: FigureColor, points: Point[], lineWidth: number, dashed?: boolean) =>
    add(color, { type: 'line', points, width: lineWidth, dashed })

  function clip(value: string, limit: number, style: TextStyle = 'small') {
    const letters = Array.from(value.replace(/\s+/g, ' ')).slice(0, 200)
    if (measure(letters.join(''), style) <= limit) return letters.join('')
    while (letters.length && measure(letters.join('') + '…', style) > limit) letters.pop()
    return letters.join('').trimEnd() + '…'
  }

  /** Renkli noktalı adlar. Satıra sığmayan alta geçer. Bittiği yeri döndürür. */
  function legend(items: { color: FigureColor; label: string; value?: string }[], top: number) {
    let x = 0
    let y = top + size
    for (const { color, label, value = '' } of items) {
      const valueWidth = value ? measure(value, 'strong') + size * 0.5 : 0
      const name = clip(label, width - valueWidth - size * 1.2)
      const itemWidth = size * 1.2 + measure(name, 'small') + valueWidth
      if (x && x + itemWidth > width) {
        x = 0
        y += size * 1.8
      }
      add(color, { type: 'circle', x: x + size * 0.4, y: y - size * 0.35, radius: size * 0.4 })
      text(name, x + size * 1.2, y)
      if (value) text(value, x + itemWidth, y, { style: 'strong', align: 'right' })
      x += itemWidth + size * 1.6
    }
    return y + size * 0.4
  }

  /** Eksenin altındaki yazılar. Kenardakiler çizimin dışına taşmaz. */
  function axis(ticks: { at: number; label: string }[], left: number, span: number, y: number) {
    let end = -Infinity
    for (const { at, label } of ticks) {
      const half = measure(label, 'small') / 2
      const middle = Math.min(left + span - half, Math.max(left + half, left + span * at))
      if (middle - half < end) continue
      text(label, middle, y, { align: 'center' })
      end = middle + half + size * 0.6
    }
  }

  switch (chart.type) {
    case 'ring':
      return { shapes, height: ring(chart.parts, chart.center) }
    case 'stacked':
      return { shapes, height: stacked(chart.parts) }
    case 'boxes':
      return { shapes, height: boxes(chart) }
    case 'line':
      return { shapes, height: timeLine(chart) }
    case 'curve':
      return { shapes, height: curve(chart) }
    case 'table':
      return { shapes, height: table(chart) }
  }

  function ring(parts: FigurePart[], center: { value: string; caption: string }) {
    const total = parts.reduce((sum, { count }) => sum + count, 0)
    const outer = size * 6
    const inner = size * 4
    // Dar kâğıtta adlar halkanın altına iner.
    const beside = width >= size * 30
    const list = parts.length * size * 1.9
    const height = beside ? Math.max(outer * 2, list) : outer * 2
    const middleX = beside ? outer : width / 2
    const middleY = height / 2
    let before = 0
    for (const { count, color } of parts) {
      const share = count / total
      // Komşu dilimler ince bir boşlukla ayrılır, çok küçük dilim kaybolmaz.
      const gap = parts.length > 1 ? Math.min(0.004, share / 3) : 0
      const steps = Math.max(2, Math.ceil(share * 120))
      const arc = (radius: number, step: number): Point => {
        const angle = 2 * Math.PI * (before + (share - gap) * (step / steps))
        return [middleX + radius * Math.sin(angle), middleY - radius * Math.cos(angle)]
      }
      const around = Array.from({ length: steps + 1 }, (_, step) => step)
      add(color, {
        type: 'area',
        points: [
          ...around.map((step) => arc(outer, step)),
          ...around.reverse().map((step) => arc(inner, step)),
        ],
      })
      before += share
    }
    text(center.value, middleX, middleY + size * 0.4, { style: 'figure', align: 'center' })
    text(clip(center.caption, inner * 1.8), middleX, middleY + size * 1.8, { align: 'center' })
    if (!beside)
      return legend(
        parts.map(({ color, label, share }) => ({ color, label, value: share })),
        height + size,
      )
    const left = outer * 2 + size * 3
    // Sayılar adlardan çok uzağa düşmesin.
    const right = Math.min(width, left + size * 26)
    parts.forEach(({ color, label, written, share }, index) => {
      const y = (height - list) / 2 + (index + 0.65) * size * 1.9
      const value = `${written} · ${share}`
      add(color, { type: 'circle', x: left + size * 0.4, y: y - size * 0.35, radius: size * 0.4 })
      text(clip(label, right - left - size * 2.4 - measure(value, 'strong')), left + size * 1.4, y)
      text(value, right, y, { style: 'strong', align: 'right' })
    })
    return height
  }

  function stacked(parts: FigurePart[]) {
    const total = parts.reduce((sum, { count }) => sum + count, 0)
    const gap = size * 0.15
    const span = width - gap * (parts.length - 1)
    let x = 0
    for (const { count, color } of parts) {
      const length = (span * count) / total
      add(color, { type: 'rect', x, y: 0, width: length, height: size * 3, radius: 0 })
      x += length + gap
    }
    return legend(
      parts.map(({ color, label, share }) => ({ color, label, value: share })),
      size * 4,
    )
  }

  function boxes({ rows, ticks, labels, marks }: Extract<FigureChart, { type: 'boxes' }>) {
    const named = rows.some(({ label }) => label)
    // Adlar sığdığı kadar yer alır, kutulara en az kâğıdın üçte ikisi kalır.
    const names = Math.max(...rows.map(({ label }) => measure(label ?? '', 'small')))
    const left = named ? Math.min(names + size * 1.4, width * 0.34) : 0
    const medians = named
      ? Math.max(measure(marks.median, 'small'), ...rows.map((r) => measure(r.median, 'strong')))
      : 0
    // En uçtaki nokta kesilmesin.
    const edge = size * 0.4
    const start = left + edge
    const span = width - start - edge - (named ? medians + size * 1.2 : 0)
    const step = named ? size * 2 : size * 3.6
    const half = named ? size * 0.55 : size * 1.2
    let y = 0
    if (named) {
      text(marks.median, width, size, { align: 'right' })
      y += size * 1.6
    }
    for (const { label, box, outliers, median } of rows) {
      const middle = y + step / 2
      const at = (value: number) => start + span * value
      if (label) text(clip(label, left - size), 0, middle + size * 0.35)
      line(
        'muted',
        [
          [at(box.lower), middle],
          [at(box.upper), middle],
        ],
        size * 0.12,
      )
      add('chart-fill', {
        type: 'rect',
        x: at(box.q1),
        y: middle - half,
        width: Math.max(size * 0.15, span * (box.q3 - box.q1)),
        height: 2 * half,
        radius: size * 0.2,
      })
      line(
        'ink',
        [
          [at(box.median), middle - half - size * 0.15],
          [at(box.median), middle + half + size * 0.15],
        ],
        size * 0.22,
      )
      for (const value of outliers)
        add('outlier', { type: 'circle', x: at(value), y: middle, radius: size * 0.3 })
      if (named) text(median, width, middle + size * 0.35, { style: 'strong', align: 'right' })
      y += step
    }
    axis(ticks, start, span, y + size)
    y += size * 2.4
    if (labels.length) {
      const cell = width / labels.length
      labels.forEach(({ label, value }, index) => {
        text(clip(label, cell - size * 0.4), index * cell, y + size)
        text(clip(value, cell - size * 0.4, 'strong'), index * cell, y + size * 2.4, {
          style: 'strong',
        })
      })
      y += size * 3.6
    }
    return legend(
      [
        { color: 'chart-fill', label: marks.middle },
        { color: 'ink', label: marks.median },
        ...(rows.some(({ outliers }) => outliers.length)
          ? [{ color: 'outlier' as const, label: marks.outlier }]
          : []),
      ],
      y,
    )
  }

  function timeLine({ points, edges, totals }: Extract<FigureChart, { type: 'line' }>) {
    const top = size * 1.8
    const plot = size * 10
    const base = top + plot
    const highest = Math.max(...points.map(({ count }) => count), 1)
    const place = (index: number): Point => [
      points.length > 1 ? (width * index) / (points.length - 1) : width / 2,
      base - (plot * points[index].count) / highest,
    ]
    const path = points.map((_, index) => place(index))
    add('green-light', { type: 'area', points: [[0, base], ...path, [width, base]] })
    line(
      'muted',
      [
        [0, base],
        [width, base],
      ],
      size * 0.08,
    )
    line('chart-fill', path, size * 0.2)
    const peak = points.findIndex(({ count }) => count === highest)
    if (peak >= 0) {
      const [x, y] = place(peak)
      const half = measure(points[peak].written, 'strong') / 2
      add('chart-fill', { type: 'circle', x, y, radius: size * 0.35 })
      text(points[peak].written, Math.min(width - half, Math.max(half, x)), y - size * 0.7, {
        style: 'strong',
        align: 'center',
      })
    }
    axis(
      edges.map((label, index) => ({ label, at: index / (edges.length - 1) })),
      0,
      width,
      base + size * 1.4,
    )
    let y = base + size * 2.4
    if (!totals.length) return y - size * 0.4
    const columns = Math.min(totals.length, Math.max(2, Math.floor(width / (size * 9))))
    const cell = width / columns
    totals.forEach(({ label, written }, index) => {
      const x = (index % columns) * cell
      const row = y + Math.floor(index / columns) * size * 3.4
      text(clip(label, cell - size * 0.6), x, row + size * 1.2)
      text(written, x, row + size * 2.6, { style: 'strong' })
    })
    y += Math.ceil(totals.length / columns) * size * 3.4
    return y - size * 0.3
  }

  function curve({ points, guides, edges }: Extract<FigureChart, { type: 'curve' }>) {
    const left = Math.max(...guides.map(({ share }) => measure(share, 'small'))) + size * 0.8
    const top = size * 0.6
    const plot = size * 11
    const base = top + plot
    const span = width - left
    const at = (x: number, y: number): Point => [left + span * x, base - plot * y]
    const path = points.map(([x, y]) => at(x, y))
    add('green-light', { type: 'area', points: [at(0, 0), ...path, at(1, 0)] })
    for (const { y, share } of guides) {
      line('line', [at(0, y), at(1, y)], size * 0.08, true)
      text(share, left - size * 0.6, base - plot * y + size * 0.35, { align: 'right' })
    }
    line('muted', [at(0, 0), at(1, 0)], size * 0.08)
    line('chart-fill', path, size * 0.2)
    for (const { x, y, value } of guides) {
      const [dotX, dotY] = at(x, y)
      add('chart-fill', { type: 'circle', x: dotX, y: dotY, radius: size * 0.35 })
      // Eğri sola yukarı çıkmaz, sağ alttaki yer boştur. Kenara yakınsa yazı sola geçer.
      const fits = dotX + size * 0.8 + measure(value, 'strong') <= width
      text(value, dotX + (fits ? size * 0.8 : -size * 0.8), dotY + (fits ? size : -size * 0.6), {
        style: 'strong',
        align: fits ? 'left' : 'right',
      })
    }
    axis(
      edges.map((label, index) => ({ label, at: index })),
      left,
      span,
      base + size * 1.4,
    )
    return base + size * 1.8
  }

  function table({ header, rows }: Extract<FigureChart, { type: 'table' }>) {
    // Dar kâğıtta ortadaki sütunun başlığı kesilmesin.
    const middle = Math.max(width * 0.16, measure(header[1], 'small') + size * 1.4)
    const columns = [0, width * 0.42, width * 0.42 + middle]
    const step = size * 2
    const cell = (value: string, column: number, y: number, style: TextStyle = 'small') =>
      text(
        clip(value, (columns[column + 1] ?? width) - columns[column] - size, style),
        columns[column],
        y,
        { style },
      )
    header.forEach((value, column) => cell(value, column, size * 1.1))
    rows.forEach((row, index) => {
      const top = step * (index + 1) - size * 0.4
      line(
        'line',
        [
          [0, top],
          [width, top],
        ],
        size * 0.08,
      )
      row.forEach((value, column) =>
        cell(value, column, top + size * 1.35, column ? 'small' : 'strong'),
      )
    })
    return step * (rows.length + 1) - size * 0.2
  }
}

interface TextLook {
  style: TextStyle
  align: TextAlign
  color: FigureColor
}
