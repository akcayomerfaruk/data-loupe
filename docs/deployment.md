# Deployment

The site is hosted on Netlify. Netlify follows the `main` branch and builds the `frontend/` folder as described in `netlify.toml`. This means that **every change pushed to `main` goes live.**

## Before a release

1. `npm run check` must pass.
2. Push the branch. GitHub Actions (`.github/workflows/frontend.yml`) runs the same checks and looks for known vulnerabilities in the dependencies.
3. On the preview address that Netlify creates for the branch, check that:
   - `/datasets/demo/overview` and `/privacy` open directly and do not return 404 after a refresh.
   - The response has a `Content-Security-Policy` header and the browser console shows no security errors.
   - Opening a file, saving a note and downloading the report all work.
4. The version number is in `frontend/package.json` and is shown on the settings page.

If something goes wrong, publish the previous version again from **Deploys** on Netlify.

## Keep the site address

The browser ties saved data to the site address. If the address changes, people can no longer see their datasets and notes, and there is no backup. Data saved on a preview address does not appear on the live site either.

The full address is written in the link preview tags in `frontend/index.html` and in the README. If it changes, both are updated.

## Link preview

When the link is shared on sites such as LinkedIn, `frontend/public/cover.png` is shown. `npm run screenshots` refreshes it together with the README images. LinkedIn keeps the old preview for a while, and its [Post Inspector](https://www.linkedin.com/post-inspector/) reads the page again.

## Security rules

`frontend/public/_headers` is published with the build. Netlify adds the headers under `/*` to every response. Files in `/assets/` are also kept by the browser for one day, because their names change with their content. The content security policy (CSP) only allows the site's own files: scripts, fonts and images cannot be loaded from other addresses, and data cannot be sent to them.

- The same rules apply in `npm run preview` and in the end-to-end tests, but not in `npm run dev`.
- Before an external source is added, the privacy policy changes first, then this file.
- Netlify features that inject scripts into the page are blocked by this policy.
- An Android version of the app would not have the Netlify headers. The same policy would have to be added to `index.html` as `<meta http-equiv="Content-Security-Policy">`. `frame-ancestors` does not work that way.

## Privacy policy

The text is in the `privacy` section of `i18n/tr.json` and `i18n/en.json`. If the stored data, the hosting or the links change, the text in both languages and the date in `pages/PrivacyPage.tsx` are updated together.
