const REGIONAL_SEGMENT_TYPES = new Set(['By Region', 'By State', 'By Country'])

export function isRegionalSegmentType(segmentType: string): boolean {
  return REGIONAL_SEGMENT_TYPES.has(segmentType)
}

/**
 * When a regional segment type is active, narrow the cascade hierarchy
 * based on selected geographies (e.g. North America -> U.S., Canada).
 */
export function filterHierarchyByGeographies(
  hierarchy: Record<string, string[]>,
  geographies: string[],
  segmentType: string
): Record<string, string[]> {
  if (!isRegionalSegmentType(segmentType) || geographies.length === 0) {
    return hierarchy
  }

  const regionKeys = Object.keys(hierarchy)
  if (regionKeys.length === 0) return hierarchy

  const selectedRegions = geographies.filter(
    (geo) => regionKeys.includes(geo) && (hierarchy[geo]?.length ?? 0) > 0
  )

  if (selectedRegions.length > 0) {
    const flattened: Record<string, string[]> = {}
    const seen = new Set<string>()
    selectedRegions.forEach((region) => {
      hierarchy[region].forEach((country) => {
        if (!seen.has(country)) {
          seen.add(country)
          flattened[country] = []
        }
      })
    })
    return flattened
  }

  const allCountries = new Set(regionKeys.flatMap((region) => hierarchy[region] || []))
  const selectedCountries = geographies.filter((geo) => allCountries.has(geo))

  if (selectedCountries.length > 0) {
    const flattened: Record<string, string[]> = {}
    selectedCountries.forEach((country) => {
      flattened[country] = []
    })
    return flattened
  }

  return hierarchy
}
