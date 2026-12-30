# Data Loupe

[![Frontend](https://github.com/akcayomerfaruk/data-loupe/actions/workflows/frontend.yml/badge.svg)](https://github.com/akcayomerfaruk/data-loupe/actions/workflows/frontend.yml)

**Data Loupe** explores CSV and Excel files right in the browser. It shows what a file looks like, points to problem records by row number and turns the result into a PDF report. Files and notes stay on the device and are never uploaded to a server.

**Live site:** https://data-loupe.netlify.app

No file is needed to try it: the app comes with a fictional order file of 1,500 rows and 19 columns (`e_ticaret_2025.csv`, with Turkish column names).

| Overview | Columns |
| :---: | :---: |
| ![Overview](docs/screenshots/01-overview.png) | ![Columns](docs/screenshots/02-columns.png) |

| Findings | Notes |
| :---: | :---: |
| ![Findings](docs/screenshots/03-findings.png) | ![Notes](docs/screenshots/04-notes.png) |

| Report |
| :---: |
| ![Report](docs/screenshots/05-report.png) |

## Features

- **Overview:** row, column, missing cell and repeated row counts, a chart of a suggested column, the findings to look at first, and a data preview that can be searched, filtered and sorted.
- **Columns:** the type of each column is detected (numeric, categorical, date, ID, text, empty) and can be changed by hand. Charts include histograms (logarithmic, linear, trimmed), value frequencies, cumulative distributions, box plots and comparisons by group.
- **Findings:** six checks look for inconsistent values, missing values, repeated rows, empty and constant columns, outlier candidates and identical columns. The affected rows can be listed and copied, and each finding can be marked as reviewed or not a problem.
- **Notes:** attached to the whole dataset, a column or a check.
- **Report:** the summary, findings, notes and any chart of any column can be selected, then saved or shared as a PDF.
- English and Turkish, light and dark themes, phone and desktop layouts.

The app shows and explains data. It never changes it.

## Tech stack

React 19, TypeScript and Vite, with no backend. Files are parsed and analyzed in Web Workers and stored in IndexedDB. Vitest and Playwright cover the calculations, every screen, accessibility and the content security policy.

## Getting started

[Node.js 24](https://nodejs.org) or newer is required. All commands run in the `frontend/` folder.

```bash
cd frontend
npm ci
npm run dev
```

On Windows, double-clicking `start-data-loupe.bat` also works: it installs the packages if needed, starts the app and opens it in the browser.

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the development server |
| `npm run build` | Checks types and builds the app (`frontend/dist/`) |
| `npm run preview` | Serves the built app locally |
| `npm run check` | Runs every check: formatting, lint, unit tests, build and browser tests |
| `npm run measure` | Measures opening time, memory and response with 1, 5 and 15 MB files (run `npm run build` first) |
| `npm run screenshots` | Refreshes the images on this page and the link preview image |

The browser tests need `npx playwright install chromium` once.

## Documentation

- [Architecture](docs/architecture.md): folders, layer rules, routes, storage
- [Testing](docs/testing.md): test types, accessibility checks, speed and memory measurements
- [Deployment](docs/deployment.md): Netlify settings, security rules, release steps

## Analysis methods

- **Reading CSV:** the first row is the header. Comma, semicolon and tab separators and UTF-8 and Windows-1254 encodings are supported.
- **Reading Excel:** visible sheets of `.xlsx` and `.xlsm` files can be opened. If several sheets have data, the app asks which one to use. The first non-empty row is the header. Saved formula results are read, dates are written as year-month-day and percentages stay numbers (25% → 0.25).
- **Column types:** a column is a date if at least 90% of its values are valid dates in the same format. Other types are inferred from the column name, code patterns, number formats (including decimal commas and Turkish thousands separators), the share of distinct values and text length.
- **Outlier candidate:** a value more than `1.5 × IQR` below the lower quartile or above the upper quartile. It is not necessarily an error.
- **Missing value:** a cell that is empty or contains only spaces. Markers such as `N/A`, `null` and `-` are reported separately.
- **Repeated row:** every row after the first whose cells are all exactly the same.

## Limitations

- Files can be up to **15 MB** and are opened one at a time. Password-protected and old `.xls` Excel files cannot be opened.
- Empty rows are skipped. If an Excel file has empty rows above the header or between records, row numbers in the app are lower than in Excel.
- Numbers beyond the safe integer range stay as text so that they are not rounded.
- Data is tied to the browser profile and the site address. There is no backup: clearing the browser data deletes it for good.

## License

Released under the [MIT License](LICENSE). The licenses of the bundled packages are listed in [licenses.txt](https://data-loupe.netlify.app/licenses.txt), which is regenerated from the packages on every build.
