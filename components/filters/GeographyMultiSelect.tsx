'use client'

import { useState, useMemo, useEffect, useRef } from 'react'
import { useDashboardStore } from '@/lib/store'
import { Check, ChevronDown, X } from 'lucide-react'
import {
  buildGeographyTree,
  filterGeographyTree,
  REGION_COUNTRIES,
} from '@/lib/geography-hierarchy'

export function GeographyMultiSelect() {
  const { data, filters, updateFilters } = useDashboardStore()
  const [isOpen, setIsOpen] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const dropdownRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [isOpen])

  const geographyTree = useMemo(() => {
    if (!data?.dimensions?.geographies) return []
    const allGeographies = data.dimensions.geographies.all_geographies || []
    return buildGeographyTree(allGeographies)
  }, [data])

  const filteredTree = useMemo(
    () => filterGeographyTree(geographyTree, searchTerm),
    [geographyTree, searchTerm]
  )

  const allSelectableNames = useMemo(() => {
    return geographyTree.filter((item) => {
      // Region headers without data (__region__) are not selectable
      return !item.uniqueKey.startsWith('__region__')
    }).map((item) => item.name)
  }, [geographyTree])

  const handleToggle = (geography: string) => {
    const current = filters.geographies
    const updated = current.includes(geography)
      ? current.filter((g) => g !== geography)
      : [...current, geography]

    updateFilters({ geographies: updated })
  }

  const handleToggleRegion = (region: string) => {
    const countries = REGION_COUNTRIES[region] || []
    const availableCountries = countries.filter((c) =>
      data?.dimensions?.geographies?.all_geographies?.includes(c)
    )
    const current = filters.geographies
    const regionSelected = current.includes(region)
    const allChildrenSelected =
      availableCountries.length > 0 &&
      availableCountries.every((c) => current.includes(c))

    if (regionSelected || allChildrenSelected) {
      updateFilters({
        geographies: current.filter(
          (g) => g !== region && !availableCountries.includes(g)
        ),
      })
    } else {
      const toAdd = [region, ...availableCountries].filter((g) => !current.includes(g))
      updateFilters({ geographies: [...current, ...toAdd] })
    }
  }

  const handleSelectAll = () => {
    updateFilters({ geographies: [...allSelectableNames] })
  }

  const handleClearAll = () => {
    updateFilters({ geographies: [] })
  }

  const removeGeography = (geography: string) => {
    updateFilters({
      geographies: filters.geographies.filter((g) => g !== geography),
    })
  }

  if (!data) return null

  const selectedCount = filters.geographies.length

  const isItemChecked = (item: (typeof geographyTree)[0]) => {
    if (item.uniqueKey.startsWith('__region__')) {
      const region = item.name
      const countries = (REGION_COUNTRIES[region] || []).filter((c) =>
        data.dimensions.geographies.all_geographies.includes(c)
      )
      return (
        filters.geographies.includes(region) ||
        (countries.length > 0 && countries.every((c) => filters.geographies.includes(c)))
      )
    }
    return filters.geographies.includes(item.name)
  }

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="w-full px-4 py-2 text-left bg-white border border-gray-300 rounded-md shadow-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 flex items-center justify-between"
      >
        <span className="text-sm text-black">
          {selectedCount === 0 ? 'Select geographies...' : `${selectedCount} selected`}
        </span>
        <ChevronDown className={`h-4 w-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute z-50 w-full mt-1 bg-white border border-gray-300 rounded-md shadow-lg max-h-96 overflow-hidden">
          <div className="p-3 border-b">
            <input
              type="text"
              placeholder="Search geographies..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm text-black placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="px-3 py-2 bg-gray-50 border-b flex gap-2">
            <button
              onClick={handleSelectAll}
              className="px-3 py-1 text-xs bg-blue-100 text-blue-700 rounded hover:bg-blue-200"
            >
              Select All
            </button>
            <button
              onClick={handleClearAll}
              className="px-3 py-1 text-xs bg-gray-100 text-black rounded hover:bg-gray-200"
            >
              Clear All
            </button>
          </div>

          <div className="overflow-y-auto max-h-64">
            {filteredTree.length === 0 ? (
              <div className="px-3 py-4 text-sm text-black text-center">
                {searchTerm ? 'No geographies found matching your search' : 'No geographies available'}
              </div>
            ) : (
              filteredTree.map((item) => {
                const isRegionHeader = item.uniqueKey.startsWith('__region__')
                const checked = isItemChecked(item)
                const onChange = isRegionHeader
                  ? () => handleToggleRegion(item.name)
                  : () => handleToggle(item.name)

                return (
                  <label
                    key={item.uniqueKey}
                    className="flex items-center px-3 py-2 hover:bg-blue-50 cursor-pointer border-t border-gray-100 first:border-t-0"
                    style={{ paddingLeft: `${0.75 + item.level * 1.25}rem` }}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={onChange}
                      className="mr-3 h-4 w-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500"
                    />
                    <span
                      className={`text-sm flex-1 ${item.isParent || isRegionHeader ? 'font-semibold text-black' : 'text-black'}`}
                    >
                      {item.level > 0 && <span className="text-gray-400 mr-1">└</span>}
                      {item.name}
                    </span>
                    {checked && <Check className="h-4 w-4 text-blue-600 shrink-0" />}
                  </label>
                )
              })
            )}
          </div>
        </div>
      )}

      {selectedCount > 0 && (
        <div className="mt-2">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs text-gray-600">
              Selected ({selectedCount})
            </span>
            <button
              type="button"
              onClick={handleClearAll}
              className="text-xs text-blue-600 hover:text-blue-800"
            >
              Clear All
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
            {filters.geographies.map((geo) => (
              <span
                key={geo}
                className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-50 text-blue-800 text-xs rounded-full border border-blue-200"
              >
                {geo}
                <button
                  type="button"
                  onClick={() => removeGeography(geo)}
                  className="hover:text-blue-900"
                  aria-label={`Remove ${geo}`}
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
