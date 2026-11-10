/**
 * Generates config/atp-template-map.v1.json and docs/ATP_TEMPLATE_MAPPING.md.
 *
 * The mapping was derived by inspecting the real Nokia Surge ATP template at XML
 * level (tables, rows, cells, merges, drawings). Locations use:
 *   table  = 1-based ordinal of TOP-LEVEL tables in the document body
 *   row    = 0-based index among that table's <w:tr>
 *   cell   = 0-based index among that row's <w:tc> (NOT grid column)
 *   imageIndex = 0-based index among drawings inside that cell
 * Every slot/field also carries `expect` assertions (label text that must be found at a
 * given table/row/cell). The generator REFUSES to run if an assertion fails, so a changed
 * template can never silently put an image in the wrong place.
 *
 * Run: node scripts/build-template-map.mjs
 */
import { writeFileSync } from 'node:fs';

const slots = [];
const fields = [];
const cellWrites = [];

const V = (...pairs) => pairs.map(([category, weight]) => ({ category, weight }));

function slot(s) {
  slots.push({
    required: true,
    sector: null,
    sub: null,
    mode: 'fixed',
    imageIndex: 0,
    labelConfidence: 'template',
    hints: [],
    ...s,
  });
}

// ------------------------------------------------------------------ Delivery Note (table 4)
const DN_MAX = 8;
for (let i = 1; i <= DN_MAX; i++) {
  slot({
    id: `dn_${i}`,
    label: `Delivery Note image ${i}`,
    section: 'Delivery Note',
    group: 'Delivery Note',
    ordinal: i,
    required: i === 1,
    visual: V(['delivery_note_document', 1], ['spreadsheet_screenshot', 0.85], ['map_or_screenshot', 0.3]),
    hints: ['delivery', 'surat jalan', ' dn '],
    location: { table: 4, row: 7, cell: 0 },
    mode: 'stack',
    imageIndex: i - 1,
    expect: [{ table: 4, row: 6, cell: 0, text: '2. Delivery Note (DN)' }],
    note:
      i === 1
        ? 'The template example stacks 5 screenshot slices in one cell. How many DN images are required is NOT confirmed; unused positions are simply omitted.'
        : 'Optional position. Omitted from the document if left empty.',
  });
}

// ------------------------------------------------------------------ Google Earth (table 4, row 5)
slot({
  id: 'google_earth',
  label: 'Google Earth screenshot (under Antenna Parameter table)',
  section: 'Site Location (Google Earth)',
  group: 'Google Earth',
  ordinal: 1,
  required: false,
  visual: V(['map_or_screenshot', 1], ['spreadsheet_screenshot', 0.2]),
  hints: ['google earth', 'earth', 'map'],
  location: { table: 4, row: 5, cell: 0 },
  mode: 'stack',
  imageIndex: 0,
  expect: [{ table: 4, row: 1, cell: 0, text: 'Antenna Parameter' }],
  labelConfidence: 'inferred',
  note: 'The template has an EMPTY, unlabeled area under the heading "1. Site Location (Google Earth)". It is presumed to be for a Google Earth screenshot but this is not stated in the template. Confirm with your supervisor before relying on it.',
});

// ------------------------------------------------------------------ Installation Photo: Site Location (table 5)
slot({
  id: 'site_photo_tower',
  label: 'Photo Tower',
  section: 'Installation Photo: Site Location',
  group: 'Site Location',
  ordinal: 1,
  visual: V(['tower_overview', 1], ['site_surroundings', 0.3]),
  hints: ['tower'],
  location: { table: 5, row: 7, cell: 0 },
  expect: [{ table: 5, row: 6, cell: 0, text: 'Photo Tower' }],
});
slot({
  id: 'site_view_site',
  label: 'View Site',
  section: 'Installation Photo: Site Location',
  group: 'Site Location',
  ordinal: 2,
  visual: V(['site_surroundings', 1], ['tower_overview', 0.5]),
  hints: ['view site', 'site view'],
  location: { table: 5, row: 7, cell: 1 },
  expect: [{ table: 5, row: 6, cell: 1, text: 'View Site' }],
});

// ------------------------------------------------------------------ BBU Installation (table 6)
const bbu = [
  ['bbu_overview', 'BBU Installation (photo directly under the section title)', 1, 0, [0, 0, 'BBU Installation'], V(['bbu_unit', 1], ['equipment_pole_overview', 0.5]), ['bbu'], 'inferred'],
  ['bbu_cabinet', 'BBU Cabinet', 3, 0, [2, 0, 'BBU Cabinet'], V(['bbu_unit', 1]), ['bbu'], 'template'],
  ['mcb_installation', 'MCB Installation', 3, 2, [2, 2, 'MCB Installation'], V(['mcb_breaker_panel', 1]), ['mcb'], 'template'],
  ['cpri_labelling_1', 'CPRI Labelling (photo 1)', 5, 0, [4, 0, 'CPRI Labelling'], V(['cpri_cables', 1], ['bbu_unit', 0.4]), ['cpri'], 'template'],
  ['cpri_labelling_2', 'CPRI Labelling (photo 2, unlabeled second cell)', 5, 2, [4, 0, 'CPRI Labelling'], V(['cpri_cables', 1], ['bbu_unit', 0.4]), ['cpri'], 'inferred'],
  ['apra_overview', 'Outdoor APRA power supply (photo directly under the sub-title)', 7, 0, [6, 0, 'Outdoor APRA power supply'], V(['power_supply_unit', 1]), ['apra', 'power'], 'inferred'],
  ['apra_installation', 'Outdoor APRA power supply Installation', 9, 0, [8, 0, 'Outdoor APRA power supply Installation'], V(['power_supply_unit', 1]), ['apra', 'power'], 'template'],
  ['equipment_pole_overview', 'Overview Equipment & Pole installation', 9, 2, [8, 2, 'Overview Equipment & Pole installation'], V(['equipment_pole_overview', 1], ['antenna_overview', 0.4], ['rru_unit', 0.3]), ['pole', 'overview'], 'template'],
  ['router_cabinet_closed', 'Router Cabinet Installation Closed', 11, 0, [10, 0, 'Router Cabinet Installation Closed'], V(['router_cabinet_closed', 1], ['router_cabinet_open', 0.15]), ['router', 'closed'], 'template'],
  ['router_cabinet_opened', 'Router Cabinet Installation Opened', 11, 2, [10, 2, 'Router Cabinet Installation Opened'], V(['router_cabinet_open', 1]), ['router', 'open'], 'template'],
];
bbu.forEach(([id, label, row, cell, [er, ec, et], visual, hints, conf], i) =>
  slot({ id, label, section: 'Installation Photo: BBU Installation', group: 'BBU Installation', ordinal: i + 1, visual, hints, location: { table: 6, row, cell }, expect: [{ table: 6, row: er, cell: ec, text: et }], labelConfidence: conf }),
);

// ------------------------------------------------------------------ Antenna Installation (table 8) + obstacle (text)
for (const s of [1, 2, 3]) {
  const b = (s - 1) * 3;
  slot({
    id: `antenna_s${s}_photo`,
    label: `Antenna photo, Sector ${s}`,
    section: 'Installation Photo: Antenna Installation',
    group: `Antenna Installation, Sector ${s}`,
    ordinal: 1,
    sector: s,
    visual: V(['antenna_overview', 1], ['rru_unit', 0.2]),
    hints: ['antenna'],
    location: { table: 8, row: b + 1, cell: 0 },
    expect: [{ table: 8, row: b, cell: 0, text: `Sector ${s}` }],
  });
  slot({
    id: `antenna_s${s}_sn`,
    label: `SN New Antenna Equipment Sector ${s}`,
    section: 'Installation Photo: Antenna Installation',
    group: `Antenna Installation, Sector ${s}`,
    ordinal: 2,
    sector: s,
    visual: V(['antenna_serial_label', 1], ['rru_serial_label', 0.3]),
    hints: ['sn', 'serial'],
    location: { table: 8, row: b + 1, cell: 1 },
    expect: [{ table: 8, row: b, cell: 1, text: `SN New Antenna Equipment Sector ${s}` }],
  });
}

// ------------------------------------------------------------------ Antenna Height (table 10): 2 images in ONE cell per sector
for (const s of [1, 2, 3]) {
  for (const n of [1, 2]) {
    slot({
      id: `antenna_height_s${s}_${n}`,
      label: `Antenna Height Sector ${s}, photo ${n} of 2`,
      section: 'Installation Photo: Antenna Height',
      group: `Antenna Height, Sector ${s}`,
      ordinal: n,
      sector: s,
      visual: V(['antenna_height_measurement', 1], ['antenna_overview', 0.4]),
      hints: ['height'],
      location: { table: 10, row: 2 * s - 1, cell: 0 },
      imageIndex: n - 1,
      expect: [{ table: 10, row: 2 * s - 2, cell: 0, text: `Sector ${s}` }],
      note: n === 1 ? 'Both photos sit side by side in one cell in the template.' : undefined,
    });
  }
}

// ------------------------------------------------------------------ RRU Installation (tables 12,13,15,16,18,19)
const rruTable = { '1a': 12, '1b': 13, '2a': 15, '2b': 16, '3a': 18, '3b': 19 };
for (const s of [1, 2, 3]) {
  for (const x of ['a', 'b']) {
    const t = rruTable[`${s}${x}`];
    const X = x.toUpperCase();
    const group = `RRU Installation, Sector ${s} ${X}`;
    slot({
      id: `rru_s${s}${x}_photo`,
      label: `RRU photo, Sector ${s} ${X}`,
      section: 'Installation Photo: RRU Installation',
      group,
      ordinal: 1,
      sector: s,
      sub: x,
      visual: V(['rru_unit', 1], ['antenna_overview', 0.3]),
      hints: ['rru'],
      location: { table: t, row: 1, cell: 0 },
      expect: [{ table: t, row: 0, cell: 0, text: `Sector ${s} ${X}` }],
    });
    slot({
      id: `rru_s${s}${x}_sn`,
      label: `SN New Module Equipment Sector ${s} ${X}`,
      section: 'Installation Photo: RRU Installation',
      group,
      ordinal: 2,
      sector: s,
      sub: x,
      visual: V(['rru_serial_label', 1], ['antenna_serial_label', 0.3]),
      hints: ['module', 'sn', 'serial'],
      location: { table: t, row: 1, cell: 1 },
      expect: [{ table: t, row: 0, cell: 1, text: `SN New Module Equipment Sector ${s} ${X}` }],
    });
    slot({
      id: `rru_s${s}${x}_bracket`,
      label: `RRU Bracket Installation Sector ${s} ${X}`,
      section: 'Installation Photo: RRU Installation',
      group,
      ordinal: 3,
      sector: s,
      sub: x,
      visual: V(['rru_bracket', 1], ['rru_unit', 0.4]),
      hints: ['bracket'],
      location: { table: t, row: 3, cell: 0 },
      expect: [{ table: t, row: 2, cell: 0, text: `RRU Bracket Installation Sector ${s} ${X}` }],
    });
  }
}

// ------------------------------------------------------------------ Antenna Azimuth (table 21) and Mechanical (table 23)
const azLoc = { 1: [1, 0, 0, 0], 2: [1, 1, 0, 1], 3: [3, 0, 2, 0] }; // [imgRow, imgCell, labelRow, labelCell]
for (const [kind, table, label, section, group, vis, hints] of [
  ['azimuth', 21, 'Antenna Azimuth', 'Installation Photo: Antenna Azimuth', 'Antenna Azimuth', V(['azimuth_or_compass_reading', 1], ['antenna_overview', 0.45]), ['azimuth', 'azimut']],
  ['mechanical', 23, 'Antenna Mechanical', 'Installation Photo: Antenna Mechanical', 'Antenna Mechanical', V(['tilt_or_mechanical_reading', 1], ['antenna_overview', 0.45]), ['mechanical', 'tilt']],
]) {
  for (const s of [1, 2, 3]) {
    const [ir, ic, lr, lc] = azLoc[s];
    slot({
      id: `${kind}_s${s}`,
      label: `${label} Sector ${s}`,
      section,
      group,
      ordinal: s,
      sector: s,
      visual: vis,
      hints,
      location: { table, row: ir, cell: ic },
      expect: [{ table, row: lr, cell: lc, text: `Sector ${s}` }],
    });
  }
}

// ------------------------------------------------------------------ Grounding per sector (tables 25,27,29) and at BBU (table 31)
const groundTable = { 1: 25, 2: 27, 3: 29 };
const grid3 = [[0, 0], [0, 1], [1, 0]];
const grid4 = [[0, 0], [0, 1], [1, 0], [1, 1]];
for (const s of [1, 2, 3]) {
  const t = groundTable[s];
  grid3.forEach(([r, c], i) =>
    slot({
      id: `grounding_s${s}_${i + 1}`,
      label: `Grounding Installation Sector ${s}, photo ${i + 1} of 3`,
      section: 'Installation Photo: Grounding',
      group: `Grounding, Sector ${s}`,
      ordinal: i + 1,
      sector: s,
      visual: V(['grounding_cables', 1]),
      hints: ['ground', 'earth'],
      location: { table: t, row: r, cell: c },
      expect: [{ table: t - 1, row: 0, cell: 0, text: `Grounding Installation Sector ${s}` }],
      labelConfidence: 'inferred',
      note: i === 0 ? 'The three cells are unlabeled in the template; order is by position (top-left, right, bottom-left).' : undefined,
    }),
  );
}
grid4.forEach(([r, c], i) =>
  slot({
    id: `grounding_bbu_${i + 1}`,
    label: `Grounding Installation at BBU, photo ${i + 1} of 4`,
    section: 'Installation Photo: Grounding',
    group: 'Grounding at BBU',
    ordinal: i + 1,
    visual: V(['grounding_cables', 1]),
    hints: ['ground', 'earth', 'bbu'],
    location: { table: 31, row: r, cell: c },
    expect: [{ table: 30, row: 0, cell: 0, text: 'Grounding Installation at BBU' }],
    labelConfidence: 'inferred',
    note: i === 0 ? 'Four unlabeled cells in a 2x2 grid; order is by position (reading order).' : undefined,
  }),
);

// ------------------------------------------------------------------ GPS (table 33)
grid4.forEach(([r, c], i) =>
  slot({
    id: `gps_${i + 1}`,
    label: `GPS Installation, photo ${i + 1} of 4`,
    section: 'Installation Photo: GPS',
    group: 'GPS Installation',
    ordinal: i + 1,
    visual: V(['gps_unit', 1], ['antenna_overview', 0.15]),
    hints: ['gps'],
    location: { table: 33, row: r, cell: c },
    expect: [{ table: 32, row: 0, cell: 0, text: 'GPS Installation' }],
    labelConfidence: 'inferred',
    note: i === 0 ? 'Four unlabeled cells in a 2x2 grid; order is by position (reading order).' : undefined,
  }),
);

// ================================================================== FIELDS (operator inputs)
const F = (f) => fields.push({ required: true, ...f });
F({ id: 'siteId', label: 'Site ID', section: 'Cover / Installation header', type: 'text', hint: 'Appears on the cover (page 1) and on the Installation Photo header.' });
F({ id: 'siteName', label: 'Site Name', section: 'Cover / Installation header', type: 'text' });
F({ id: 'region', label: 'Region', section: 'Cover', type: 'text' });
F({ id: 'siteAddress', label: 'Site Address', section: 'Cover', type: 'multiline' });
F({ id: 'longitude', label: 'Longitude', section: 'Cover', type: 'longitude', hint: 'Decimal degrees, e.g. 106.80172' });
F({ id: 'latitude', label: 'Latitude', section: 'Cover', type: 'latitude', hint: 'Decimal degrees, e.g. -6.19574' });
F({ id: 'btsType', label: 'BTS Type', section: 'Cover', type: 'text' });
F({ id: 'sow', label: 'SOW', section: 'Cover', type: 'text' });
F({ id: 'poNumber', label: 'PO Number', section: 'Cover', type: 'multiline', hint: 'Free text; the template cell is a Word mail-merge field that will be replaced by this text.' });
F({ id: 'band', label: 'Band', section: 'Installation header', type: 'text' });
F({ id: 'detailSow', label: 'Detail SOW', section: 'Installation header', type: 'text' });
for (const s of [1, 2, 3]) F({ id: `height_s${s}`, label: `Antenna Height Sector ${s} (m)`, section: 'Antenna parameters (page 3)', type: 'number', min: 0, max: 200, sector: s });
for (const s of [1, 2, 3]) F({ id: `azimuth_s${s}`, label: `Azimuth Antenna Sector ${s} (degrees)`, section: 'Antenna parameters (page 3)', type: 'number', min: 0, max: 360, sector: s, hint: 'Numeric design value entered by you. Not read from photos.' });
for (const s of [1, 2, 3]) F({ id: `mechanical_s${s}`, label: `Mechanical Antenna Sector ${s} (degrees)`, section: 'Antenna parameters (page 3)', type: 'number', min: -90, max: 90, sector: s });
for (const s of [1, 2, 3]) F({ id: `obstacle_s${s}`, label: `Have Obstacle in Front Antenna, Sector ${s}`, section: 'Antenna Installation (page 5+)', type: 'yesno', sector: s });

// ================================================================== CELL WRITES (field -> template cell)
const W = (w) => cellWrites.push(w);
const coverRows = [
  ['Site ID', { field: 'siteId' }],
  ['Site Name', { field: 'siteName' }],
  ['Region', { field: 'region' }],
  ['Site Address', { field: 'siteAddress' }],
  ['Longitude / Latitude', { join: { fields: ['longitude', 'latitude'], sep: ' / ', suffix: '' } }],
  ['BTS Type', { field: 'btsType' }],
  ['SOW', { field: 'sow' }],
  ['PO Number', { field: 'poNumber' }],
];
coverRows.forEach(([label, value], r) =>
  W({ id: `cover_${r}`, table: 1, row: r, cell: 2, value, expect: [{ table: 1, row: r, cell: 0, text: label }] }),
);
[['Site ID', 'siteId'], ['Site Name', 'siteName'], ['Band', 'band'], ['Detail SOW', 'detailSow']].forEach(([label, field], r) =>
  W({ id: `install_header_${r}`, table: 5, row: r, cell: 2, value: { field }, expect: [{ table: 5, row: r, cell: 0, text: label }] }),
);
W({ id: 'loc_height', table: 4, row: 2, cell: 1, value: { join: { fields: ['height_s1', 'height_s2', 'height_s3'], sep: ' / ', suffix: '' } }, expect: [{ table: 4, row: 2, cell: 0, text: 'Antenna Height ( m )' }] });
W({ id: 'loc_azimuth', table: 4, row: 3, cell: 1, value: { join: { fields: ['azimuth_s1', 'azimuth_s2', 'azimuth_s3'], sep: '/', suffix: '' } }, expect: [{ table: 4, row: 3, cell: 0, text: 'Azimuth Antenna ( * )' }] });
W({ id: 'loc_mechanical', table: 4, row: 4, cell: 1, value: { join: { fields: ['mechanical_s1', 'mechanical_s2', 'mechanical_s3'], sep: ' / ', suffix: '°' } }, expect: [{ table: 4, row: 4, cell: 0, text: 'Mechanical Antenna' }] });
[1, 2, 3].forEach((s) =>
  W({ id: `obstacle_s${s}`, table: 8, row: (s - 1) * 3 + 2, cell: 1, value: { field: `obstacle_s${s}`, upper: true }, expect: [{ table: 8, row: (s - 1) * 3 + 2, cell: 0, text: 'Have Obstacle in Front Antenna' }] }),
);

// ================================================================== TEMPLATE-LEVEL RULES
const template = {
  description: 'Nokia Surge ATP template "PER 15 OKTOBER 2026" (structure verified against the supplied file).',
  /** Content from the first body paragraph whose text contains this is OUT OF SCOPE and is not generated. */
  outOfScope: {
    boundaryText: 'SITE ACCEPTANCE DOCUMENT CHECKLIST',
    /** Expected body index of the boundary paragraph in the supplied template (sanity check only). */
    expectedBoundaryBodyIndex: 96,
    /** The section properties that govern the kept pages are stored on a later paragraph; they are re-applied as the final sectPr. */
    keepSectPrFromBodyIndex: 133,
    /** Table of contents (table 3) rows that point to out-of-scope sections; removed from the output. */
    toc: { table: 3, removeRowsStartingWith: ['4.', '5.', '6.'] },
  },
  /** Strings from the example site that must NOT survive in the output (used by tests as a leak check). */
  exampleDataMarkers: ['31JKB_0197', 'TBG_GEREJASALVATOR', '31JKT_0237', 'FWA 5G SA', '014029690'],
};

const map = { mapVersion: 1, generatedBy: 'scripts/build-template-map.mjs', template, slots, fields, cellWrites };
writeFileSync('config/atp-template-map.v1.json', JSON.stringify(map, null, 1));

// ------------------------------------------------------------------ human-readable doc
let md = `# ATP template mapping (v1)\n\nGenerated from \`config/atp-template-map.v1.json\` by \`scripts/build-template-map.mjs\`. Do not edit by hand.\n\n`;
md += `Locations: **table** = n-th top-level table in the document body (1-based), **row** = 0-based \`<w:tr>\`, **cell** = 0-based \`<w:tc>\` in that row (not the grid column), **img** = 0-based picture inside the cell. Every entry also asserts a label text at a known location; if the label is not found the generator refuses to run.\n\n`;
md += `## Scope\n\n- Included: cover, content table, Site Location (Google Earth) data + Delivery Note, and all "Installation Photo" tables through GPS Installation.\n- Excluded: everything from the paragraph "${template.outOfScope.boundaryText}" onward (BTS VSWR Test, Capture Integration Test, Capture Device Serial Number, etc.). The output document ends before it, and the table-of-contents rows for those sections are removed.\n- Signature table on the cover (Surge / PMO / NOKIA) is left untouched for humans to sign.\n\n`;
md += `## Photo slots (${slots.length})\n\n| Slot id | Label | Section / group | Table,Row,Cell,img | Mode | Required | Label source |\n|---|---|---|---|---|---|---|\n`;
for (const s of slots) md += `| \`${s.id}\` | ${s.label} | ${s.section} / ${s.group} | ${s.location.table},${s.location.row},${s.location.cell},${s.imageIndex} | ${s.mode} | ${s.required ? 'yes' : 'no'} | ${s.labelConfidence} |\n`;
md += `\n"inferred" = the template does not name that cell; the meaning was inferred from layout. Confirm with a supervisor before relying on those.\n\n## Fields (${fields.length})\n\n| Field id | Label | Type | Required |\n|---|---|---|---|\n`;
for (const f of fields) md += `| \`${f.id}\` | ${f.label} | ${f.type} | ${f.required ? 'yes' : 'no'} |\n`;
md += `\n## Text cells written\n\n| Write id | Table,Row,Cell | Value |\n|---|---|---|\n`;
for (const w of cellWrites) md += `| \`${w.id}\` | ${w.table},${w.row},${w.cell} | ${JSON.stringify(w.value)} |\n`;
md += `\n## Open questions (not resolvable from the template alone)\n\n1. **Delivery Note**: how many images are required? The example has 5 stacked screenshot slices; we allow 1 to ${DN_MAX}.\n2. **Google Earth area** (page 3): empty in the template; presumed screenshot placeholder. Slot \`google_earth\` is optional and marked "inferred".\n3. **Unlabeled photo cells** (BBU overview, second CPRI photo, APRA overview, Grounding x3 per sector, Grounding at BBU x4, GPS x4): meaning inferred from position.\n4. **Hand-off**: the generated file ends before the checklist. If another team must continue in the SAME file, a "keep untouched" mode would be needed (it would carry example data from another site); not implemented.\n`;
writeFileSync('docs/ATP_TEMPLATE_MAPPING.md', md);
console.log(`slots=${slots.length} fields=${fields.length} cellWrites=${cellWrites.length}`);
