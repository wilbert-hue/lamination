import type { DataRecord } from './types'

/** Cross Value: End-Use Application × Technology matrix */
export const CROSS_VALUE_SEGMENT_TYPE = 'Cross Value'

export const CROSS_VALUE_END_USE_PARENTS = [
  'Food Packaging',
  'Medical Packaging',
  'Industrial Packaging',
  'Consumer Goods',
  'Personal Care and Cosmetics',
  'Others (Pet Food Packaging, etc.)',
] as const

export const CROSS_VALUE_TECHNOLOGIES = [
  'Solvent Based Adhesives',
  'Solvent Free Adhesives',
  'Water Based Adhesives',
  'Heat Seal Adhesives',
  'Cold Seal Adhesives',
] as const

export interface AdvancedSegmentSelection {
  type: string
  segment: string
  id: string
  segmentPath?: string[]
}

export function isCrossMatrixSegmentType(segmentType: string): boolean {
  return segmentType === CROSS_VALUE_SEGMENT_TYPE
}

export function isCrossValueEndUseParent(name: string): boolean {
  return (CROSS_VALUE_END_USE_PARENTS as readonly string[]).includes(name)
}

export function isCrossValueTechnology(name: string): boolean {
  return (CROSS_VALUE_TECHNOLOGIES as readonly string[]).includes(name)
}

export const CHART_PATH_SEPARATOR = ' → '

/** Display label for a selected segment (shows full path for Cross Value). */
export function formatAdvancedSegmentLabel(seg: AdvancedSegmentSelection): string {
  if (seg.segmentPath && seg.segmentPath.length > 1) {
    return seg.segmentPath.join(CHART_PATH_SEPARATOR)
  }
  return seg.segment
}

/**
 * Whether a record belongs to a chart/filter label (handles "Parent → Child" paths).
 */
export function recordMatchesSelectedChartLabel(
  record: DataRecord,
  selectedLabel: string,
  options?: {
    advancedSegments?: AdvancedSegmentSelection[]
    segmentType?: string
    isRegionSegmentType?: boolean
  }
): boolean {
  const { advancedSegments, segmentType, isRegionSegmentType } = options || {}

  if (advancedSegments?.length && segmentType) {
    const matched = advancedSegments.some(
      (seg) =>
        seg.type === segmentType &&
        recordMatchesAdvancedSegment(record, seg, { isRegionSegmentType })
    )
    if (matched) return true
  }

  if (record.segment === selectedLabel) return true

  const hierarchy = record.segment_hierarchy
  if (hierarchy.level_1 === selectedLabel || hierarchy.level_2 === selectedLabel) {
    return true
  }

  const normalized = selectedLabel.replace(/\s*->\s*/g, CHART_PATH_SEPARATOR)
  if (normalized.includes(CHART_PATH_SEPARATOR)) {
    const parts = normalized.split(CHART_PATH_SEPARATOR).map((p) => p.trim())
    if (parts.length >= 2) {
      const parent = parts[0]
      const leaf = parts[parts.length - 1]
      return (
        hierarchy.level_1 === parent &&
        (hierarchy.level_2 === leaf || record.segment === leaf)
      )
    }
  }

  return false
}

export function recordBelongsToAnySelectedChartLabel(
  record: DataRecord,
  selectedLabels: string[],
  options?: {
    advancedSegments?: AdvancedSegmentSelection[]
    segmentType?: string
    isRegionSegmentType?: boolean
  }
): boolean {
  return selectedLabels.some((label) =>
    recordMatchesSelectedChartLabel(record, label, options)
  )
}

/** Stable unique id for an advanced segment (path-aware for Cross Value). */
export function getAdvancedSegmentId(
  type: string,
  segment: string,
  segmentPath?: string[]
): string {
  if (segmentPath && segmentPath.length > 0) {
    return `${type}::${segmentPath.join('::')}`
  }
  return `${type}::${segment}`
}

/** Unique entries for filters.segments (avoids collapsing duplicate leaf names). */
export function advancedSegmentsToFilterSegmentNames(
  segments: AdvancedSegmentSelection[]
): string[] {
  return segments.map((s) => formatAdvancedSegmentLabel(s))
}

/** Leaf names for aggregation helpers (path selections use labels, not duplicate leaves). */
export function getSelectedSegmentNamesForCharts(
  advancedSegments: AdvancedSegmentSelection[],
  segmentType: string
): string[] {
  return advancedSegments
    .filter((seg) => seg.type === segmentType)
    .map((seg) =>
      seg.segmentPath && seg.segmentPath.length >= 2
        ? formatAdvancedSegmentLabel(seg)
        : seg.segment
    )
}

/**
 * Chart/table series key for a record when Cross Value leaf technologies are selected
 * without a single parent — one series per end-use parent, not one summed total.
 */
export function getCrossMatrixSeriesKey(
  record: DataRecord,
  selectedSegmentNames: string[]
): string | null {
  if (!isCrossMatrixSegmentType(record.segment_type)) return null

  const level1 = record.segment_hierarchy?.level_1?.trim() || ''
  const level2 = record.segment_hierarchy?.level_2?.trim() || ''

  if (!level1 || !level2 || level1 === level2) return null

  const selectionIsTechnologyOnly = selectedSegmentNames.some(
    (name) => isCrossValueTechnology(name) && !isCrossValueEndUseParent(name)
  )

  if (!selectionIsTechnologyOnly) return null

  const matchesSelection = selectedSegmentNames.some(
    (name) => record.segment === name || level2 === name
  )

  return matchesSelection ? level1 : null
}

/**
 * Whether an advanced segment selection matches a data record.
 */
export function recordMatchesAdvancedSegment(
  record: DataRecord,
  seg: AdvancedSegmentSelection,
  options?: { isRegionSegmentType?: boolean }
): boolean {
  if (seg.type !== record.segment_type) return false

  const hierarchy = record.segment_hierarchy
  const path =
    seg.segmentPath && seg.segmentPath.length > 0
      ? seg.segmentPath
      : undefined

  // Full path match (e.g. Food Packaging → Solvent Based Adhesives)
  if (path && path.length >= 2) {
    const parent = path[0]
    const leaf = path[path.length - 1]
    return (
      hierarchy.level_1 === parent &&
      (record.segment === leaf || hierarchy.level_2 === leaf)
    )
  }

  if (path && path.length === 1) {
    const parent = path[0]
    if (isCrossMatrixSegmentType(seg.type)) {
      return hierarchy.level_1 === parent || record.segment === parent
    }
    return (
      hierarchy.level_1 === parent ||
      record.segment === parent ||
      hierarchy.level_2 === parent
    )
  }

  // Cross Value: parent end-use only
  if (isCrossMatrixSegmentType(seg.type) && isCrossValueEndUseParent(seg.segment)) {
    return hierarchy.level_1 === seg.segment
  }

  // Cross Value: technology only — match leaf rows (may be multiple parents)
  if (isCrossMatrixSegmentType(seg.type) && isCrossValueTechnology(seg.segment)) {
    return (
      record.segment === seg.segment ||
      hierarchy.level_2 === seg.segment
    )
  }

  if (seg.segment === record.segment) return true

  if (options?.isRegionSegmentType && seg.segment === record.geography) {
    return true
  }

  const hierarchyMatch = Boolean(
    hierarchy.level_1 === seg.segment ||
      hierarchy.level_2 === seg.segment ||
      hierarchy.level_3 === seg.segment ||
      hierarchy.level_4 === seg.segment ||
      (hierarchy.level_5 && hierarchy.level_5 === seg.segment)
  )

  // Cross Value: do not treat level_2-only hierarchy match as parent selection
  if (isCrossMatrixSegmentType(seg.type) && hierarchyMatch) {
    if (isCrossValueTechnology(seg.segment) && hierarchy.level_2 === seg.segment) {
      return true
    }
    if (isCrossValueEndUseParent(seg.segment) && hierarchy.level_1 === seg.segment) {
      return true
    }
    return false
  }

  return hierarchyMatch
}
