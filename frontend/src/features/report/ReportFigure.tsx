import { useLayoutEffect, useRef, useState } from 'react'
import { useI18n } from '../../i18n'
import type { FigureChart } from './reportCharts'
import { drawFigure, figureTextSize, type ColoredShape, type TextStyle } from './drawFigure'

const canvas = document.createElement('canvas')
const weight = (style: TextStyle) => (style === 'small' ? 400 : 700)

/** Kâğıdın genişliğine göre çizilir: dar ekranda grafik küçülür, yazısı küçülmez. */
export function ReportFigure({ chart }: { chart: FigureChart }) {
  const { t } = useI18n()
  const frame = useRef<HTMLDivElement>(null)
  const [paper, setPaper] = useState<{ width: number; size: number; family: string } | null>(null)
  useLayoutEffect(() => {
    const node = frame.current!
    const measure = () => {
      const { fontSize, fontFamily } = getComputedStyle(node)
      setPaper({ width: node.clientWidth, size: parseFloat(fontSize), family: fontFamily })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    // Yazı tipi inince yazıların genişliği değişir.
    void document.fonts?.ready.then(() => frame.current && measure())
    return () => observer.disconnect()
  }, [])

  const context = canvas.getContext('2d')
  const figure =
    paper && paper.width > 0
      ? drawFigure(chart, {
          ...paper,
          measure: (text, style) => {
            if (!context) return 0
            context.font = `${weight(style)} ${paper.size * figureTextSize[style]}px ${paper.family}`
            return context.measureText(text).width
          },
        })
      : null
  return (
    <div ref={frame} className="report-figure" translate="no">
      {figure && paper ? (
        <svg
          width={paper.width}
          height={figure.height}
          role="img"
          aria-label={t('report.chartValues', { title: chart.title, list: chart.list })}
        >
          {figure.shapes.map((shape, index) => (
            <FigureShape key={index} shape={shape} size={paper.size} />
          ))}
        </svg>
      ) : null}
    </div>
  )
}

const anchors = { left: 'start', center: 'middle', right: 'end' } as const

function FigureShape({ shape, size }: { shape: ColoredShape; size: number }) {
  const color = `var(--${shape.color})`
  switch (shape.type) {
    case 'rect':
      return (
        <rect
          x={shape.x}
          y={shape.y}
          width={shape.width}
          height={shape.height}
          rx={shape.radius}
          fill={color}
        />
      )
    case 'circle':
      return <circle cx={shape.x} cy={shape.y} r={shape.radius} fill={color} />
    case 'area':
      return <polygon points={shape.points.join(' ')} fill={color} />
    case 'line':
      return (
        <polyline
          points={shape.points.join(' ')}
          fill="none"
          stroke={color}
          strokeWidth={shape.width}
          strokeDasharray={shape.dashed ? `${size * 0.3} ${size * 0.3}` : undefined}
        />
      )
    case 'text':
      return (
        <text
          x={shape.x}
          y={shape.y}
          fill={color}
          fontSize={size * figureTextSize[shape.style]}
          fontWeight={weight(shape.style)}
          textAnchor={anchors[shape.align]}
        >
          {shape.value}
        </text>
      )
  }
}
