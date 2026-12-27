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

The local server listens on loopback only. This is not a production multi-user deployment. If you publish it separately, implement authenticated access, TLS and appropriate API restrictions first. The application performs individual, on-demand Places lookups rather than bulk download or storage of Google Maps results. The exported Excel report contains the uploaded screen records and independent field notes. Each map-pin distance is approximate and does not measure distance to the building boundary. Google Maps Platform terms: https://cloud.google.com/maps-platform/terms .
## Deploy to Vercel

The project includes Node.js serverless functions in `api/` and homepage routing in `vercel.json`, following [Vercel's Node.js runtime documentation](https://vercel.com/docs/functions/runtimes/node-js). No build step or npm dependencies are required.

1. Push this project to your Git repository and import it in Vercel.
2. Set the Root Directory to the folder containing `vercel.json`. Use Framework Preset **Other** and keep the settings from `vercel.json` (empty Build Command, Output Directory `public`).
3. In Project Settings → Environment Variables, add `GOOGLE_MAPS_KEY` for Production and, if needed, Preview. Enable Places API (New) and billing for this key.
4. Deploy. After changing environment variables, redeploy to apply them.
5. Open the deployment URL, upload your workbook, and try an individual nearby lookup.

Alternatively, run `npx vercel` from this folder for a preview deployment, then `npx vercel --prod` for production after setting the environment variable.

Vercel runs `api/index.js` for the homepage and `api/review.js` for lookups. `npm start` remains the local-only server. Local `.env` files are excluded from deployment; enter the secret in Vercel instead. Workbook processing and field notes remain in the browser session, so download the report before closing the page. The interface's “Private workspace” label does not enforce authentication; configure access protection before sharing a deployment that uses your billed API key.
