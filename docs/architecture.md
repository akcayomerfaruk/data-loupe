# Architecture

The app runs entirely in the browser and has no backend. It is built with React 19, TypeScript and Vite. There is no styling framework, only plain CSS.

## Folders

```text
.github/workflows/   Automated checks
docs/                These guides and the README images
frontend/
├── e2e/             Playwright tests
├── public/          Files published as they are, security headers (_headers)
├── licensesFile.ts  Collects package licenses into licenses.txt during the build
├── scripts/         Measurements, screenshots, fonts and the pandas comparison
└── src/
    ├── app/         Entry point, routing, shared layout, menu
    ├── pages/       Pages that connect routes to screens
    ├── features/    datasets, overview, columns, findings, notes, report, settings
    ├── components/  Shared parts: dialog, select box, charts, table
    ├── engine/      CSV and Excel reading, column types, statistics, findings, workers
    ├── storage/     IndexedDB and preferences
    ├── platform/    Copying, sharing and saving files
    ├── i18n/        Texts (tr.json, en.json), number and date formatting
    └── styles/      Color and size variables, shared styles
```

## Layer rules

Dependencies go one way. ESLint enforces this (`eslint.config.js`).

```text
app → pages → features → components → engine
                  ├────→ storage
                  └────→ platform
```

- A feature never imports from another feature. Shared parts move to `components/`.
- `engine/` knows nothing about React, browser storage or interface text. It returns codes and numbers, and the interface builds the sentences.
- Only `storage/` accesses browser storage. Other layers use `storage/index.ts`.
- Interface text is never written in the code. It is added to both language files under the same key, and tests check both.

## When a file is opened

1. `features/datasets/analysis.ts` hands the file to a worker, so the interface stays responsive.
2. `engine/analysis.ts` runs four steps: reading, column types, statistics and findings. It reports each step, and the loading screen shows them.
3. The dataset and column summaries are written to IndexedDB. If that fails, the app keeps working in memory and shows a warning.
4. The overview opens.

`engine/excel.ts` reads Excel files. If several sheets have data, the worker first returns their names and the loading screen asks which one to open.

A file is identified by the SHA-256 hash of its content. For Excel files with several sheets, the sheet name is part of the hash. When the same file is opened again, its notes and choices are still there.

## Staying responsive with large files

- **Search** prepares all rows in short slices (`useSearchQuery`), so typing never waits. It does not use a worker: copying the rows of a 15 MB file to one blocked the page for 0.2 to 0.9 seconds, longer than the work itself.
- **Column numbers** are read once and shared by the charts and findings (`engine/columnNumbers.ts`). Only the last three columns are kept, to limit memory.
- **Column details** follow the selection: the list reacts first, then the details, then the grouped box plot (`useDeferredValue`, `usePainted`).
- **Changing a column type** repeats only the two checks that depend on it (`updateFindings`).
- **Finding cards** build only the rows they show (`EvidenceTable`).
- **Sample data** is calculated when it is first shown.

## Recalculating saved files

When the calculation rules change, `currentProfileVersion` in `engine/profile.ts` is increased. Saved datasets are then recalculated when they are opened.

## Routes

| Route                                                   | Screen                                                                              |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `/`                                                     | Redirects to the last dataset, or to `/welcome` on the first visit                  |
| `/welcome`                                              | Welcome, loading and file errors                                                    |
| `/datasets`                                             | Files and settings                                                                  |
| `/datasets/:datasetId/overview`                         | Overview                                                                            |
| `/datasets/:datasetId/columns/:columnNumber`            | Column details, numbered from 1                                                     |
| `/datasets/:datasetId/findings/:check`                  | `inconsistent`, `missing`, `repeat`, `constant`, `outlier`, `equal`                 |
| `/datasets/:datasetId/notes`, `/notes/:noteId`          | Note list and the open note                                                         |
| `/datasets/:datasetId/notes/new`, `/notes/:noteId/edit` | Note dialog, shown over the screen it was opened from, which returns when it closes |
| `/datasets/:datasetId/report`                           | Report                                                                              |
| `/privacy`                                              | Privacy policy                                                                      |
| `/licenses.txt`                                         | Open source licenses as a plain text file                                           |

`datasetId` is the first 12 characters of the file's identifier. **File names, column names, cell values and note text are never written to the address or the page title**, because both stay in the browser history.

## Data stored on the device

| Location                               | Content                                                              |
| -------------------------------------- | -------------------------------------------------------------------- |
| IndexedDB `veri-atlasi` / `datasets`   | File rows and column summaries                                       |
| IndexedDB `veri-atlasi` / `workspaces` | Notes, column types set by hand, finding marks, report chart choices |
| `localStorage`                         | `veri-atlasi.active.v1`, `.language.v1`, `.theme.v1`                 |
| `sessionStorage`                       | `veri-atlasi.scroll.v1` (scroll positions)                           |

`veri-atlasi` is the first name of the project. It stays because existing records become invisible if the database name or version changes. When a new record is added, the privacy policy is updated too (`privacy.storage`), and `e2e/security.spec.ts` checks this.

## Interface

Similar places share the same structure, and new screens follow it.

**Layout**

- Columns, findings, notes and the report have a list on the left and details on the right (`.detail-layout`). List rows are as wide as the search and select boxes above them.
- The background of the selected row or tab slides to its new place (`useSlidingIndicator`). Expandable sections use `details`, and their shared transition is in `base.css`.
- The top and bottom menus have the color of the page. Content fades out under them instead of being cut by a line.
- Long lists use `components/ShortList.tsx`: the first rows are visible, and "Show all" makes the list scroll inside itself.
- "Add note" stays at the bottom left of every dataset screen (`.quick-note`). The space it takes is in the `--quick-note` variable, and sticky lists get shorter by that amount.
- Content is at most 1520 px wide (`--page-width` minus the insets). Charts are shown in at most two columns.

**Charts and findings**

- Charts have a title, a one-line summary, the chart and a note. Controls are at the top right (`components/charts/ChartFrame.tsx`). All charts of a column are visible without opening a section.
- The six checks share one structure: a finding picker at the top and a single card below. The picker is hidden when there is only one finding.
- Finding cards show the name and status, the effect, the evidence, a suggestion and the buttons (`features/findings/FindingCard.tsx`).
- The order of importance is defined once (`engine/priority.ts`) and used by the overview and the report.

**Report**

- The preview (`ReportPreview`) and the PDF (`reportPdf.ts`) look the same. When one changes, the other changes too.
- `drawFigure.ts` turns the added charts into shapes, and both the preview and the PDF draw those shapes. Bar charts are drawn separately in each.
- Chart choices are saved with the dataset in the `report` field. Older records do not have this field.

**Dialogs, forms and messages**

- Files are always added from the same dialog (`AddFileDialog`).
- Confirmation questions open in a dialog, not inside the page (`components/Dialog.tsx`). The main button is always on the far right.
- The note dialog grows from the corner of the "Add note" button and shrinks back to it (`.note-dialog`).
- Form warnings look the same everywhere: a bubble under the first invalid field (`components/FieldWarning.tsx`). Forms use `noValidate`, so the browser's own bubble does not appear. Labels of required fields have the `.required` class.
- Temporary messages drop down in the center, below the top menu (`components/Toast.tsx`).

**Colors and sizes**

- Green is normal, orange means attention, and red is only for deleting and errors.
- Orange stays small: a dot (`.attention-dot`), an icon or a label, never a large background.
- Colors and sizes come from `styles/tokens.css`. Components do not contain color codes.
- Font sizes are in `rem` and follow the browser's font size setting.
- Touch targets are at least 48 px on phones.
- Every animation has a `prefers-reduced-motion` alternative.
