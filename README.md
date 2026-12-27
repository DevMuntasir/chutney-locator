# ChutneyAds Location Review

Downloadable local Node.js version of the private web application. It uses the same review interface with a small local server and optional server-side `.env` configuration. No npm dependencies are needed.

## Quick start (Windows)

1. Install Node.js 20 or later from https://nodejs.org/.
2. Extract the ZIP and open the project folder in VS Code or a terminal.
3. Run `copy .env.example .env` in Command Prompt (or `Copy-Item .env.example .env` in PowerShell).
4. Open `.env` and enter your Google Maps key after `GOOGLE_MAPS_KEY=`. Places API (New) and billing must be enabled. Never commit or share `.env`.
5. Run `npm start`.
6. Open http://localhost:3000 in your browser. Upload the original screen-location workbook.

On macOS/Linux, use `cp .env.example .env` for step 3.

`npm test` runs local tests (using a mocked Google response, no real API charges). The live Google API has not been tested with your credentials. Google may charge for each lookup. `GOOGLE_ROUTES_KEY` is unnecessary for straight-line distance.

The local server listens on loopback only. The app opens without a password. Use HTTPS for hosted deployments. The application performs individual, on-demand Places lookups rather than bulk download or storage of Google Maps results. The exported Excel report contains the uploaded screen records and independent field notes. Each map-pin distance is approximate and does not measure distance to the building boundary. Google Maps Platform terms: https://cloud.google.com/maps-platform/terms .
## Deploy to Vercel

The project includes Node.js serverless functions in `api/` and homepage routing in `vercel.json`, following [Vercel's Node.js runtime documentation](https://vercel.com/docs/functions/runtimes/node-js). No build step or npm dependencies are required.

1. Push this project to your Git repository and import it in Vercel.
2. Set the Root Directory to the folder containing `vercel.json`. Use Framework Preset **Other** and keep the settings from `vercel.json` (empty Build Command, Output Directory `public`).
3. In Project Settings → Environment Variables, add `GOOGLE_MAPS_KEY` for Production and, if needed, Preview. Enable Places API (New) and billing for this key.
4. Deploy. After changing environment variables, redeploy to apply them.
5. Open the deployment URL, upload your workbook, and try an individual nearby lookup.

Alternatively, run `npx vercel` from this folder for a preview deployment, then `npx vercel --prod` for production after setting the environment variable.

Vercel runs `api/index.js` for the homepage, `api/review.js` for lookups, and `api/workbooks.js` for saved workbooks. `npm start` remains the local-only server. Local `.env` files are excluded from deployment; enter secrets in Vercel instead.

## Supabase persistence setup

1. Create a Supabase project. Open **SQL Editor**, paste the contents of [`supabase/schema.sql`](supabase/schema.sql), and run it once. It creates the workbook table and the function used to save individual reviews. Environment variables alone cannot create this schema.
2. In Vercel's Environment Variables (or local `.env`), add:

   ```dotenv
   SUPABASE_URL=https://YOUR_PROJECT.supabase.co
   SUPABASE_SECRET_KEY=YOUR_SERVER_SECRET_KEY
   GOOGLE_MAPS_KEY=YOUR_GOOGLE_PLACES_KEY
   ```

   Use a Supabase `sb_secret_...` key from Project Settings → API Keys. A legacy `service_role` key also works. These credentials remain on the server; never use a public frontend variable for the secret key. See [Supabase's API key documentation](https://supabase.com/docs/guides/getting-started/api-keys).
3. Redeploy Vercel, or restart `npm start` locally.
4. Open the deployment URL without a login. Everyone with the URL can view and edit this shared workspace and use its Google lookup endpoint. Old APP_PASSWORD variables are ignored by this version.
5. Upload a workbook. Wait for **Workbook saved to Supabase**. Click **Save review** after changing status or notes; wait for the success message before closing. Reload to verify restoration.

The last opened workbook is restored on reload. On another browser, the most recently updated workbook opens by default. Use **Saved workbooks** to switch between the latest 100 workbooks; **Refresh list** fetches changes to the list. Reopen a workbook to fetch other reviewers' edits. **Close workbook** clears the view without deleting saved data. Uploading another file creates a separate workbook, including when its filename matches an existing workbook.

Only parsed sheet records, column headings, review status, and independent notes are saved. The original Excel binary and Google live lookup results are not stored. Workbooks may contain at most 20,000 records and the cloud save payload must be below 3 MB; the app shows an error and keeps the loaded data available for export if saving fails. **Save workbook to cloud** retries a failed initial upload. Failed review saves can be retried with **Save review**. Unsaved changes do not survive closing the tab.

The database enables Row Level Security and denies direct access to anonymous and authenticated frontend roles. The server uses its privileged key; the app's API is publicly accessible without login. Reviews of different rows are updated independently; when two people save the same row, the last successful save wins. Original sheet data has no delete endpoint in the app; manage retention in Supabase.

`npm test` checks password-free access, server-only credentials, upload/reload/review requests, validation, and error handling with mocked services. It does not run a real Supabase project or incur Google API charges.

## Optional database lookup cache

Full Google Places result storage is disabled by default. Google's standard Places policies restrict storage of names and other response content; enable this feature only if your agreement permits storing the returned fields. See https://developers.google.com/maps/documentation/places/web-service/policies .

When authorized, rerun `supabase/schema.sql`, set `GOOGLE_PLACES_CACHE_ENABLED=true` on your server (Vercel environment variables or local `.env`), and restart/redeploy. The server saves successful results, including empty results, to `nearby_lookup_cache`. Subsequent requests for the exact same coordinates and minimum/maximum distance use Supabase without calling Google. Different coordinates or ranges trigger a new lookup. The UI identifies saved results and displays their save time. Results persist until deleted; delete a cache row in Supabase to fetch fresh results. Existing results fetched before this feature cannot be recovered and must be fetched once again. If the cache cannot be read, the server reports an error instead of silently making a billable Google request. If saving fails after a lookup, the UI shows a warning.
