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
# chutney-locator
