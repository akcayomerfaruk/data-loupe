# Testing

Commands run in the `frontend/` folder. `npm run check` runs everything.

| Type | Tool | Location | Command |
| --- | --- | --- | --- |
| Unit and component | Vitest, Testing Library | Next to the file, `*.test.ts(x)` | `npm test` |
| End to end | Playwright (Chromium) | `e2e/*.spec.ts` | `npm run test:e2e` |

- End-to-end tests open the built app at `127.0.0.1:4237` with the same security rules as the live site.
- One file: `npm run test:e2e -- notes`. One test: `npm run test:e2e -- -g "test name"`.
- New screens and dialogs are added to the list in `e2e/views.ts`. The contrast, label, touch target, large text, motion and security tests go through this list.
- Before a bug is fixed, a failing test that shows it is written.
- Statistics are compared with fixed values produced by pandas (`scripts/reference-statistics.py`, `scripts/reference-charts.py`).

## Accessibility

**Checked automatically** (`e2e/accessibility.spec.ts`, `e2e/appearance.spec.ts`)

- axe rules: labels, roles, heading order and text contrast in both themes
- Every button can be reached with the keyboard alone, and the focus is visible and not covered
- Nothing overflows at a width of 360 px or with text at twice the size
- Nothing moves when "reduce motion" is on

**To be checked by hand.** Automated checks do not replace these, and they have not been done yet:

- [ ] With TalkBack (Android): opening a file, switching columns, marking a finding, writing a note, saving a report
- [ ] The same tasks with NVDA (Windows)
- [ ] All screens on Android with the largest font size

## Time and memory

Run `npm run build`, then `npm run measure`. The script generates the same 1, 5 and 15 MB files on every run, opens each one three times and reports the median. Time is measured from choosing the file until the preview table appears.

December 26, 2026, desktop computer (Windows 11), Chromium, 390 px wide:

| File | Rows | Opening time | Peak memory |
| --- | --- | --- | --- |
| 1 MB | 18,130 | 0.2 s | 173 MB |
| 5 MB | 90,703 | 1.4 s | 385 MB |
| 15 MB | 272,157 | 4.0 s | 749 MB |

Time grows with file size. The load on the computer affects the result: on December 23 the same 15 MB file took 8.0 seconds.

**Not yet measured on a real phone.** These numbers do not apply to phones and do not show whether the 15 MB limit suits them. To measure:

1. Turn on USB debugging on the phone and connect it to the computer. The Android platform tools (`adb`) must be installed on the computer.
2. On the computer, run `npm run build` and `npm run preview -- --port 4173`, then `adb reverse tcp:4173 tcp:4173`.
3. Open `http://localhost:4173` in Chrome on the phone. Do not use the network address (`192.168…`): the browser feature that calculates the file identifier only works on `localhost` and HTTPS.
4. Open the 1, 5 and 15 MB files and note the times. Read the memory use with `adb shell dumpsys meminfo com.android.chrome`.
