/**
 * Geography hierarchy: regions and their countries.
 * Matches the Excel / import dataset structure.
 */

export const GEOGRAPHY_REGIONS = [
  'North America',
  'Europe',
  'Asia Pacific',
  'Latin America',
  'Middle East',
  'Africa',
] as const

export type GeographyRegion = (typeof GEOGRAPHY_REGIONS)[number]

export const REGION_COUNTRIES: Record<string, string[]> = {
  'North America': ['U.S.', 'Canada'],
  Europe: ['U.K.', 'Germany', 'France', 'Italy', 'Spain', 'Russia', 'Rest of Europe'],
  'Asia Pacific': [
    'China',
    'Japan',
    'India',
    'Australia',
    'ASEAN',
    'South Korea',
    'Rest of Asia Pacific',
  ],
  'Latin America': ['Brazil', 'Mexico', 'Argentina', 'Rest of Latin America'],
  'Middle East': ['GCC', 'Israel', 'Rest of Middle East'],
  Africa: ['North Africa', 'Central Africa', 'South Africa'],
}

/** All countries across regions (flat). */
export function getAllCountries(): string[] {
  return Object.values(REGION_COUNTRIES).flat()
}

/** Find parent region for a country, if any. */
export function getParentRegion(geography: string): string | null {
  for (const [region, countries] of Object.entries(REGION_COUNTRIES)) {
    if (countries.includes(geography)) return region
  }
  return null
}

export interface GeographyTreeItem {
  name: string
  level: number
  isParent: boolean
  uniqueKey: string
}

/**
 * Build hierarchical geography list for UI (Global → regions → countries).
 * Only includes geographies present in `availableSet`.
 */
export function buildGeographyTree(availableGeographies: string[]): GeographyTreeItem[] {
  const available = new Set(availableGeographies)
  const structured: GeographyTreeItem[] = []
  const placed = new Set<string>()

  if (available.has('Global')) {
    structured.push({ name: 'Global', level: 0, isParent: false, uniqueKey: 'Global' })
    placed.add('Global')
  }

  for (const region of GEOGRAPHY_REGIONS) {
    const countries = (REGION_COUNTRIES[region] || []).filter((c) => available.has(c))
    const regionAvailable = available.has(region)

    if (!regionAvailable && countries.length === 0) continue

    if (regionAvailable) {
      structured.push({
        name: region,
        level: 0,
        isParent: countries.length > 0,
        uniqueKey: region,
      })
      placed.add(region)
    } else if (countries.length > 0) {
      structured.push({
        name: region,
        level: 0,
        isParent: true,
        uniqueKey: `__region__${region}`,
      })
    }

    countries.forEach((country) => {
      structured.push({
        name: country,
        level: 1,
        isParent: false,
        uniqueKey: `${region}::${country}`,
      })
      placed.add(country)
    })
  }

  // Any remaining geographies not in the standard tree
  availableGeographies.forEach((geo) => {
    if (!placed.has(geo)) {
      structured.push({ name: geo, level: 0, isParent: false, uniqueKey: geo })
      placed.add(geo)
    }
  })

  return structured
}

/**
 * Ordered flat list: Global, then each region and its countries.
 */
export function buildOrderedGeographyList(availableGeographies: string[]): string[] {
  return buildGeographyTree(availableGeographies).map((item) => item.name)
}

/**
 * Filter tree by search term (keeps parents when a child matches).
 */
/**
 * Whether a data record matches selected geographies (exact name only).
 * Does not roll up countries into regions or substitute Global — each geography
 * in the JSON is a complete market view (region totals are not sums of countries).
 */
export function recordMatchesGeographyFilter(
  recordGeography: string,
  selectedGeographies: string[]
): boolean {
  if (selectedGeographies.length === 0) return true
  return selectedGeographies.includes(recordGeography)
}

export function filterGeographyTree(
  items: GeographyTreeItem[],
  searchTerm: string
): GeographyTreeItem[] {
  if (!searchTerm.trim()) return items

  const search = searchTerm.toLowerCase()
  const matchingKeys = new Set<string>()

  items.forEach((item) => {
    if (item.name.toLowerCase().includes(search)) {
      matchingKeys.add(item.uniqueKey)
      if (item.level === 1) {
        const regionKey = item.uniqueKey.split('::')[0]
        const parent = items.find((i) => i.name === regionKey || i.uniqueKey === regionKey)
        if (parent) matchingKeys.add(parent.uniqueKey)
      }
      if (item.isParent) {
        items
          .filter((i) => i.level === 1 && i.uniqueKey.startsWith(`${item.name}::`))
          .forEach((child) => matchingKeys.add(child.uniqueKey))
      }
    }
  })

  return items.filter((item) => matchingKeys.has(item.uniqueKey))
}
