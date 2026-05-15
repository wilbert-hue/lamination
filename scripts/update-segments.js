const fs = require('fs');
const path = require('path');

const DATA = path.join(__dirname, '..', 'public', 'data');
const CROSS_SEGMENT = 'By End-Use Application Vs By Technology';
const YEARS = Array.from({ length: 13 }, (_, i) => String(2020 + i));

const TECHNOLOGIES = [
  'Solvent Based adhesives',
  'Solvent Free adhesives',
  'Water Based adhesives',
  'Heat Seal adhesives',
  'Cold Seal Adhesives',
];

const END_USE_PARENTS = [
  'Food Packaging',
  'Medical Packaging',
  'Industrial Packaging',
  'Consumer Goods',
  'Personal Care and Cosmetics',
  'Others (Pet Food Packaging, etc.)',
];

const REGIONS = {
  'North America': ['U.S.', 'Canada'],
  Europe: ['U.K.', 'Germany', 'France', 'Italy', 'Spain', 'Russia', 'Rest of Europe'],
  'Asia Pacific': ['China', 'Japan', 'India', 'Australia', 'ASEAN', 'South Korea', 'Rest of Asia Pacific'],
  'Latin America': ['Brazil', 'Mexico', 'Argentina', 'Rest of Latin America'],
  'Middle East': ['GCC', 'Israel', 'Rest of Middle East'],
  Africa: ['North Africa', 'Central Africa', 'South Africa'],
};

function round1(n) {
  return Math.round(n * 10) / 10;
}

function getYears(node) {
  if (!node || typeof node !== 'object') return null;
  if (node['2020'] !== undefined) return node;
  for (const v of Object.values(node)) {
    const found = getYears(v);
    if (found) return found;
  }
  return null;
}

function sumChildren(node) {
  const ts = {};
  for (const year of YEARS) ts[year] = 0;
  for (const val of Object.values(node)) {
    const years = getYears(val);
    if (years) {
      for (const year of YEARS) ts[year] = round1(ts[year] + (years[year] || 0));
    }
  }
  return ts;
}

function flatSelfRef(name, ts) {
  return { [name]: { [name]: ts } };
}

function normalizeFlatEndUse(endUseNode) {
  const result = {};
  for (const parent of END_USE_PARENTS) {
    const node = endUseNode[parent];
    if (!node) continue;
    const ts = getYears(node) || sumChildren(node);
    if (ts) result[parent] = flatSelfRef(parent, ts);
  }
  return result;
}

function buildCrossSegmentHierarchy(flatEndUse, techData) {
  const ratios = TECHNOLOGIES.map((t) => techData[t]?.[t]?.['2024'] || 0);
  const sum = ratios.reduce((a, b) => a + b, 0) || 1;
  const result = {};

  for (const parent of END_USE_PARENTS) {
    const parentTs = getYears(flatEndUse[parent]);
    if (!parentTs) continue;
    result[parent] = {};
    ratios.forEach((total, i) => {
      const ratio = total / sum;
      const child = {};
      for (const year of YEARS) child[year] = round1((parentTs[year] || 0) * ratio);
      result[parent][TECHNOLOGIES[i]] = child;
    });
  }
  return result;
}

function buildDistributionChannel(techData) {
  const totalTs = {};
  for (const year of YEARS) {
    totalTs[year] = TECHNOLOGIES.reduce((s, t) => s + (techData[t]?.[t]?.[year] || 0), 0);
  }
  const scaled = (factor) => Object.fromEntries(YEARS.map((y) => [y, round1(totalTs[y] * factor)]));
  return {
    Direct: flatSelfRef('Direct', scaled(0.42)),
    'Indirect Sales (Via Distributors)': flatSelfRef('Indirect Sales (Via Distributors)', scaled(0.58)),
  };
}

function buildStructure(items) {
  const obj = {};
  for (const item of items) obj[item] = {};
  return obj;
}

function buildRegionStructure() {
  const obj = {};
  for (const [region, countries] of Object.entries(REGIONS)) {
    obj[region] = buildStructure(countries);
  }
  return obj;
}

function buildCrossStructure() {
  const obj = {};
  for (const parent of END_USE_PARENTS) {
    obj[parent] = buildStructure(TECHNOLOGIES);
  }
  return obj;
}

function transform(raw) {
  const g = raw.Global;
  const techData = g['By Technology'];
  const flatEndUse = normalizeFlatEndUse(g['By End-Use Application']);
  const crossSegment = buildCrossSegmentHierarchy(flatEndUse, techData);

  return {
    Global: {
      'By Technology': g['By Technology'],
      'By Resin / Chemistry Type': g['By Resin / Chemistry Type'],
      'By End-Use Application': flatEndUse,
      [CROSS_SEGMENT]: crossSegment,
      'By Distribution Channel': buildDistributionChannel(techData),
      'By Region': g['By Region'],
    },
  };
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
      'By Distribution Channel': buildStructure(['Direct', 'Indirect Sales (Via Distributors)']),
      'By Region': buildRegionStructure(),
    },
  };
}

for (const file of ['value.json', 'volume.json']) {
  const p = path.join(DATA, file);
  const raw = JSON.parse(fs.readFileSync(p, 'utf8'));
  fs.writeFileSync(p, JSON.stringify(transform(raw), null, 2) + '\n');
}

fs.writeFileSync(
  path.join(DATA, 'segmentation_analysis.json'),
  JSON.stringify(buildSegmentationAnalysis(), null, 2) + '\n'
);

const sample = JSON.parse(fs.readFileSync(path.join(DATA, 'value.json'), 'utf8'));
console.log('Segment types:', Object.keys(sample.Global));
console.log('End-Use (flat):', Object.keys(sample.Global['By End-Use Application']));
console.log('Cross-segment parents:', Object.keys(sample.Global[CROSS_SEGMENT]));
console.log('Cross-segment children:', Object.keys(sample.Global[CROSS_SEGMENT]['Food Packaging']));
