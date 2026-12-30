# Organon Scooters — standalone mobile test
This folder contains the independent mobile scooter module, price comparisons and server-side GBFS adapters. No changes to the existing Transit index or Worker are required. The test Worker serves HTML, CSS, JS and a same-origin API from the separate `organon-scooters-test` script. `assets.mjs` is generated from index.html, scooters.css and scooters.mjs (three exported string constants HTML, CSS, JS). Future integration: import `mountScooters(root,{apiBase:...,initialCity:...,testMode:false})` in the main Transit view, include scoped CSS and Leaflet 1.9.4, call returned destroy() on view exit.

## Sources
- Dott public GBFS Berlin/Cologne (Berlin catalog CC BY 4.0; confirm terms before full release).
- NRW.Mobidrom Voi/Bolt Cologne/Bonn, authenticated read-only via published shared OAuth client (CC BY-SA 4.0 catalog). Supply `MOBIDROM_CLIENT_SECRET` as Worker secret, never in the browser or source.
- Missing providers are marked pending; no invented live locations/prices. Bolt stale snapshots excluded.
- Freshness: maximum 15 minutes provider snapshot age, reject >5 minutes in future. City feeds cached 60–240 s (Bolt 300 s), not polled if page hidden. Browser GPS remains in browser; API accepts only city.
- Price calculations support explicit simple EUR one-minute linear GBFS plans; no guess if plan is missing, complex, non-EUR or surge-priced. Identical total cents share rating. 1/5 endpoints when at least two distinct tariffs. Demonstration mode intentionally fictional, no rental actions.
- This test uses OSM tiles with attribution and provider status. It is not production-ready or a booking platform.
