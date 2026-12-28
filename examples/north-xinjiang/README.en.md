# North Xinjiang Loop Example

This package uses the travel-map interactions and route planner for a large North Xinjiang self-drive loop.

## Contents

- 40 places across Urumqi, Altay, Sayram Lake, Ili, the Duku Highway, and the optional southern extension to Kuqa.
- Route sections with colors, seasonal road notes, and loop planning rules.
- Embedded WebP images with source and license records.
- A real regional offline terrain image.
- Editable itineraries with place filtering, route ordering, OSRM road matching, offline fallback, and JSON, GeoJSON, KML, GPX, and CSV export.
- A collapsible sidebar, right-side desktop place details, day-based itinerary checks, and configurable geocoding search.

Build the package from the repository root.

```sh
node scripts/validate-data.mjs examples/north-xinjiang/trip.json
node scripts/build.mjs dist/north-xinjiang.html examples/north-xinjiang/trip.json
```

The source coordinates and exports use WGS84. The current package can use an online provider that needs display conversion, but the data package remains WGS84. Check road access, scenic area opening status, reservations, border permits, and weather before travel.

Use the [place research and image guide](../../docs/research-and-image-guide.en.md) when adding another region or collecting new image resources.

## Plan a trip in 3.0

Open Plan (行程) after selecting stops. Set transport, travel minutes and lodging in 交通与费用. Use 预算与返程 for group spending and the final leg. Export JSON before changing versions. [User guide](../../docs/user-guide.en.md)
