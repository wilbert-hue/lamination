/**
 * Import market data from Excel pivot sheets into value.json, volume.json,
 * and segmentation_analysis.json.
 *
 * Flat segments: Value / Volume sheets (matches Excel pivot tables).
 * Cross Value matrix: Cross Value / Cross Volume sheets.
 * Master Sheet is not used for numeric data (regional By Technology totals differ).
 */

const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');

const EXCEL_FILE = path.join(
  __dirname,
  '..',
  'Copy of Dataset-Global Lamination Adhesives for Flexible Packaging Market.xlsx'
);
const DATA_DIR = path.join(__dirname, '..', 'public', 'data');

const CROSS_SEGMENT = 'Cross Value';
const YEARS = Array.from({ length: 13 }, (_, i) => String(2021 + i));

const END_USE_PARENTS = [
  'Food Packaging',
  'Medical Packaging',
  'Industrial Packaging',
  'Consumer Goods',
  'Personal Care and Cosmetics',
  'Others (Pet Food Packaging, etc.)',
];

const TECHNOLOGIES = [
  'Solvent Based Adhesives',
  'Solvent Free Adhesives',
  'Water Based Adhesives',
  'Heat Seal Adhesives',
  'Cold Seal Adhesives',
];

const FLAT_SEGMENT_TYPES = [
  'By Technology',
  'By Resin / Chemistry Type',
  'By End-Use Application',
  'By Distribution Channel',
];

const SEGMENT_TYPES = [
  ...FLAT_SEGMENT_TYPES,
  'By Region',
  'By Country',
];

const REGIONS = [
  'North America',
  'Europe',
  'Asia Pacific',
  'Latin America',
  'Middle East',
  'Africa',
];

const REGION_COUNTRIES = {
  'North America': ['U.S.', 'Canada'],
  Europe: ['U.K.', 'Germany', 'France', 'Italy', 'Spain', 'Russia', 'Rest of Europe'],
  'Asia Pacific': ['China', 'Japan', 'India', 'Australia', 'ASEAN', 'South Korea', 'Rest of Asia Pacific'],
  'Latin America': ['Brazil', 'Mexico', 'Argentina', 'Rest of Latin America'],
  'Middle East': ['GCC', 'Israel', 'Rest of Middle East'],
  Africa: ['North Africa', 'Central Africa', 'South Africa'],
};

const ALL_GEOS = new Set([
  'Global',
  ...REGIONS,
  ...Object.values(REGION_COUNTRIES).flat(),
]);

function round1(n) {
  return Math.round(n * 10) / 10;
}

/** Years are in pivot columns 1–13 (2021–2033). */
function parseYearsPivot(row) {
  const years = {};
  for (let i = 0; i < YEARS.length; i++) {
    const val = row[1 + i];
    if (typeof val === 'number' && !Number.isNaN(val)) {
      years[YEARS[i]] = round1(val);
    }
  }
  return years;
}

function ensurePath(root, keys) {
  let node = root;
  for (const key of keys) {
    if (!node[key]) node[key] = {};
    node = node[key];
  }
  return node;
}

function setFlatSegment(data, geo, segmentType, segmentName, years) {
  if (!segmentName || segmentName === segmentType) return;
  const leaf = ensurePath(data, [geo, segmentType, segmentName]);
  leaf[segmentName] = { ...years };
}

function setCrossSegment(data, geo, parent, child, years) {
  if (!parent || !child) return;
  const leaf = ensurePath(data, [geo, CROSS_SEGMENT, parent]);
  leaf[child] = { ...years };
}

function setRegionCountry(data, region, country, years) {
  const leaf = ensurePath(data, ['Global', 'By Region', region]);
  leaf[country] = { ...years };
}

function isPivotDataRow(label) {
  if (!label || label === 'Row Labels') return false;
  if (label.startsWith('Global Lamination')) return false;
  return true;
}

function isGeoHeader(row, label, nextLabel) {
  if (!ALL_GEOS.has(label)) return false;
  const years = parseYearsPivot(row);
  if (Object.keys(years).length === 0 && SEGMENT_TYPES.includes(nextLabel)) return true;
  if (label === 'Global' && SEGMENT_TYPES.includes(nextLabel)) return true;
  return false;
}

/**
 * Parse Value or Volume pivot sheet (hierarchical row labels).
 */
function parsePivotSheet(sheetRows) {
  const data = {};
  let currentGeo = null;
  let currentSegmentType = null;

  for (let i = 0; i < sheetRows.length; i++) {
    const row = sheetRows[i];
    const label = String(row[0] || '').trim();
    if (!isPivotDataRow(label)) continue;

    const nextLabel = String(sheetRows[i + 1]?.[0] || '').trim();
    const years = parseYearsPivot(row);

    if (SEGMENT_TYPES.includes(label)) {
      currentSegmentType = label;
      continue;
    }

    // Global > By Region > region totals (e.g. North America 490.6) — skip aggregates
    if (
      currentGeo === 'Global' &&
      currentSegmentType === 'By Region' &&
      REGIONS.includes(label) &&
      Object.keys(years).length > 0
    ) {
      continue;
    }

    // Region > By Country → Global > By Region > region > country
    if (
      REGIONS.includes(currentGeo) &&
      currentSegmentType === 'By Country' &&
      Object.keys(years).length > 0
    ) {
      setRegionCountry(data, currentGeo, label, years);
      continue;
    }

    if (isGeoHeader(row, label, nextLabel)) {
      currentGeo = label;
      currentSegmentType = null;
      continue;
    }

    if (!currentGeo) continue;

    if (
      currentSegmentType &&
      FLAT_SEGMENT_TYPES.includes(currentSegmentType) &&
      Object.keys(years).length > 0
    ) {
      setFlatSegment(data, currentGeo, currentSegmentType, label, years);
    }
  }

  return data;
}

/**
 * Parse Cross Value or Cross Volume pivot (End-Use parent × Technology child).
 */
function parseCrossPivotSheet(sheetRows) {
  const data = {};
  let currentGeo = null;
  let currentParent = null;

  for (let i = 0; i < sheetRows.length; i++) {
    const row = sheetRows[i];
    const label = String(row[0] || '').trim();
    if (!isPivotDataRow(label)) continue;

    const nextLabel = String(sheetRows[i + 1]?.[0] || '').trim();
    const years = parseYearsPivot(row);

    if (
      ALL_GEOS.has(label) &&
      !END_USE_PARENTS.includes(label) &&
      !TECHNOLOGIES.includes(label)
    ) {
      const isGeoRow =
        Object.keys(years).length === 0 || END_USE_PARENTS.includes(nextLabel);
      if (isGeoRow) {
        currentGeo = label;
        currentParent = null;
        continue;
      }
    }

    if (!currentGeo) continue;

    if (END_USE_PARENTS.includes(label)) {
      currentParent = label;
      continue;
    }

    if (
      currentParent &&
      TECHNOLOGIES.includes(label) &&
      Object.keys(years).length > 0
    ) {
      setCrossSegment(data, currentGeo, currentParent, label, years);
    }
  }

  return data;
}

function mergeData(flat, cross) {
  const merged = JSON.parse(JSON.stringify(flat));
  for (const geo of Object.keys(cross)) {
    if (!cross[geo]?.[CROSS_SEGMENT]) continue;
    if (!merged[geo]) merged[geo] = {};
    merged[geo][CROSS_SEGMENT] = cross[geo][CROSS_SEGMENT];
  }
  return merged;
}

function buildStructure(items) {
  const obj = {};
  for (const item of items) obj[item] = {};
  return obj;
}

function buildCrossStructure() {
  const obj = {};
  for (const parent of END_USE_PARENTS) {
    obj[parent] = buildStructure(TECHNOLOGIES);
  }
  return obj;
}

function buildRegionStructure() {
  const obj = {};
  for (const [region, countries] of Object.entries(REGION_COUNTRIES)) {
    obj[region] = buildStructure(countries);
  }
  return obj;
}

function buildSegmentationAnalysis() {
  return {
    Global: {
      'By Technology': buildStructure(TECHNOLOGIES),
      'By Resin / Chemistry Type': buildStructure([
        'Polyurethane (PU)',
        'Acrylic',
        'Epoxy',
        'Polyvinyl Acetate (PVAc)',
        'Others (silicone, polyolefin, bio-based)',
      ]),
      'By End-Use Application': buildStructure(END_USE_PARENTS),
      [CROSS_SEGMENT]: buildCrossStructure(),
      'By Distribution Channel': buildStructure([
        'Direct',
        'Indirect Sales (Via Distributor Sales)',
      ]),
      'By Region': buildRegionStructure(),
    },
  };
}

function verifyNoDoubleCountGlobal(data, label) {
  const g = data.Global;
  if (!g) return;

  const tech2024 = TECHNOLOGIES.reduce(
    (s, t) => s + (g['By Technology']?.[t]?.[t]?.['2024'] || 0),
    0
  );
  const cross2024 = END_USE_PARENTS.reduce((s, p) => {
    return (
      s +
      TECHNOLOGIES.reduce((s2, t) => s2 + (g[CROSS_SEGMENT]?.[p]?.[t]?.['2024'] || 0), 0)
    );
  }, 0);
  const endUse2024 = END_USE_PARENTS.reduce(
    (s, p) => s + (g['By End-Use Application']?.[p]?.[p]?.['2024'] || 0),
    0
  );

  console.log(
    `[${label}] Global 2024 — Technology sum: ${tech2024.toFixed(1)}, Cross Value sum: ${cross2024.toFixed(1)}, End-Use sum: ${endUse2024.toFixed(1)}`
  );
}

function main() {
  if (!fs.existsSync(EXCEL_FILE)) {
    console.error('Excel file not found:', EXCEL_FILE);
    process.exit(1);
  }

  const wb = XLSX.readFile(EXCEL_FILE);
  const valueFlat = parsePivotSheet(
    XLSX.utils.sheet_to_json(wb.Sheets['Value'], { header: 1, defval: '' })
  );
  const valueCross = parseCrossPivotSheet(
    XLSX.utils.sheet_to_json(wb.Sheets['Cross Value'], { header: 1, defval: '' })
  );
  const volumeFlat = parsePivotSheet(
    XLSX.utils.sheet_to_json(wb.Sheets['Volume'], { header: 1, defval: '' })
  );
  const volumeCross = parseCrossPivotSheet(
    XLSX.utils.sheet_to_json(wb.Sheets['Cross Volume'], { header: 1, defval: '' })
  );

  const valueData = mergeData(valueFlat, valueCross);
  const volumeData = mergeData(volumeFlat, volumeCross);
  const segmentation = buildSegmentationAnalysis();

  fs.writeFileSync(path.join(DATA_DIR, 'value.json'), JSON.stringify(valueData, null, 2) + '\n');
  fs.writeFileSync(path.join(DATA_DIR, 'volume.json'), JSON.stringify(volumeData, null, 2) + '\n');
  fs.writeFileSync(
    path.join(DATA_DIR, 'segmentation_analysis.json'),
    JSON.stringify(segmentation, null, 2) + '\n'
  );

  const naSolvent =
    volumeData['North America']?.['By Technology']?.['Solvent Based Adhesives']?.[
      'Solvent Based Adhesives'
    ]?.['2021'];
  const naFoodCross =
    volumeData['North America']?.[CROSS_SEGMENT]?.['Food Packaging']?.['Solvent Based Adhesives']?.[
      '2021'
    ];

  console.log('Import complete (from Value/Volume + Cross pivot sheets).');
  console.log('Geographies (volume):', Object.keys(volumeData).length);
  console.log('NA By Technology Solvent 2021 (expect ~189.1):', naSolvent);
  console.log('NA Cross Value Food/Solvent 2021 (expect ~46.2):', naFoodCross);

  verifyNoDoubleCountGlobal(valueData, 'value');
  verifyNoDoubleCountGlobal(volumeData, 'volume');
}

main();
