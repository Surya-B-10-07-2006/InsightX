# InsightX PDF Export — Layout & Design System

## Page size
A4 landscape: **297 × 210 mm**. All coordinates are in millimetres.

## Module structure

```
src/services/pdf/
├── theme.ts          Design tokens (palette, type scale, spacing, band helpers)
├── validate.ts       Input validation, sanitisation, security-status helpers
├── layout.ts         Page chrome (header/footer), drawing primitives, audit log
├── export.ts         Orchestrator — wires all pages, saves file
├── components/
│   ├── table.ts      Zebra-row table with repeating header on page breaks
│   ├── chip.ts       Inline severity / band badge
│   ├── gauge.ts      Score ring (cover + executive overview)
│   ├── barChart.ts   Diverging horizontal SHAP bar chart
│   ├── forecastChart.ts  Connected-dot forecast chart
│   └── bullets.ts    Wrapped bullet list
└── pages/
    ├── p01Cover.ts               Cover page
    ├── p02ExecutiveOverview.ts   Executive overview
    ├── p03ScopeContext.ts        Scope and context
    ├── p04KeyFindings.ts         Key findings (3 cards)
    ├── p05PredictedScenarios.ts  Predicted failure scenarios
    ├── p06RiskDrivers.ts         SHAP risk drivers
    ├── p07Hotspots.ts            Code hotspots
    ├── p08SecurityDepsLicensing.ts  Security, deps, licensing
    ├── p09Forecast.ts            Defect forecast
    ├── p10ActionPlan.ts          Action plan
    ├── p11DecisionSummary.ts     Decision summary & reliability
    └── pAppendix.ts              Data quality notes (conditional)
```

## Changing design tokens

All tokens live in `theme.ts`. No other file hard-codes colours or sizes.

### Palette (`C`)
```ts
C.NAVY   = [24, 43, 73]    // header band, section headings
C.INK    = [28, 38, 50]    // body text
C.MUTED  = [92, 108, 124]  // captions, metadata
C.PALE   = [246, 248, 251] // alternating table row background
C.RED    = [186, 55, 55]   // CRITICAL band, failed security
C.AMBER  = [181, 122, 34]  // HIGH band, warnings
C.GREEN  = [42, 126, 78]   // LOW band, reducing-risk bars
C.BLUE   = [52, 108, 156]  // MEDIUM band, bullet dots, links
```

### Type scale (`T`)
```ts
T.DISPLAY = 22   // cover title
T.H1      = 15   // page title
T.H2      = 11   // section heading
T.BODY    = 9    // body text
T.SMALL   = 7.5  // table cells, meta
T.CAPTION = 6.5  // footer, chips
T.LINE_H  = 1.4  // line-height multiplier
```

### Page geometry (`PAGE`)
```ts
PAGE.W         = 297   // A4 landscape width (mm)
PAGE.H         = 210   // A4 landscape height (mm)
PAGE.ML        = 14    // outer margin left/right
PAGE.MT        = 26    // top of content area (below header band)
PAGE.FOOTER_Y  = 200   // y of footer hairline
PAGE.CONTENT_W = 269   // usable width (W - ML*2)
PAGE.GUTTER    = 6     // column gutter
```

## Audit log

Every text draw call appends a `TextEntry` to `doc.__ixLog`:
```ts
interface TextEntry {
  text: string;
  x: number; y: number; w: number; h: number;
  page: number;
}
```
Tests can use this to assert bounding boxes stay within card boundaries.

## Adding a new page

1. Create `pages/pXX<Name>.ts` exporting a `render<Name>(doc, data, pageNum, analyzedAt, revision)` function.
2. Import and call it in `export.ts`, incrementing `p`.
3. Update `totalPages` in `export.ts`.

## Running tests

```bash
cd frontend
npm test
```
