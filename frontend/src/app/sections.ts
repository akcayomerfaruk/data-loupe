import { Columns3, LayoutGrid, ListChecks, NotebookText, type LucideIcon } from 'lucide-react'
import type { Section } from '../pages/paths'

export const sectionIcons: Record<Section, LucideIcon> = {
  overview: LayoutGrid,
  columns: Columns3,
  findings: ListChecks,
  notes: NotebookText,
}
export const sectionKeys = Object.keys(sectionIcons) as Section[]
