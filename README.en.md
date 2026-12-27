# Configurable Travel Map

[中文说明](README.md) · [English user guide](docs/user-guide.en.md) · [Data format](docs/data-format.en.md)

[![Build map](https://github.com/Dawn-zxj/travel-map/actions/workflows/build.yml/badge.svg)](https://github.com/Dawn-zxj/travel-map/actions/workflows/build.yml)
[![Latest release](https://img.shields.io/github/v/release/Dawn-zxj/travel-map?display_name=tag)](https://github.com/Dawn-zxj/travel-map/releases/latest)

## What you can do with it

The project turns an agent's place research, coordinates, images, and transport notes into a map that supports comparison and route planning.

- **Research and compare places** by area, category, priority, or keyword, then read photos, notes, route hints, and sources in the right-side detail panel.
- **Make choices** by adding places to the itinerary, hiding places you are not considering, and showing only the current trip.
- **Plan each day** with automatic day assignment, editable start and visit times, cross-day drag and drop, and daily feasibility warnings.
- **Generate road routes** through OSRM when online, group nearby places for calculation, and repeat city waypoints when the route needs to return before continuing.
- **Reuse the framework** for another region, start point, end point, date range, and place list by copying a data package.
- **Give agents a consistent research workflow** with the [place research and image guide](docs/research-and-image-guide.en.md).

Start with the complete Tibet example.

- [Open the Tibet single file HTML](https://github.com/Dawn-zxj/travel-map/releases/latest/download/tibet-trip-map-2027.html)
- [Download the Tibet example ZIP](https://github.com/Dawn-zxj/travel-map/releases/latest/download/tibet-trip-map-2027.zip)
- [View all releases](https://github.com/Dawn-zxj/travel-map/releases/latest)

Travel planning often produces a long table of places, transport notes, and cautions. A table is hard to use when you need to compare locations, remove low priority stops, and turn the final choices into a practical route.

This project turns research results into an interactive map. You can filter places by area and category, select the places you want to visit, hide places you are not considering, choose the start and end points, and generate a road route when online.

The project is configuration driven. A new region mainly needs a new travel data package. The page layout, editing tools, filters, itinerary panel, road routing, import and export features can stay the same.

The itinerary panel supports day cards and a timeline. It estimates driving and visit time, flags days that exceed the configured capacity, accepts cross-day drag and drop, and colors road segments by day. The place editor also provides configurable geocoding search with one-click fill or add actions.

## Try the examples

### Tibet example

The Tibet package is a complete example with 66 places, route data, embedded images, image credits, offline terrain imagery, and route planning rules.

- [Open the Tibet single file HTML](https://github.com/Dawn-zxj/travel-map/releases/latest/download/tibet-trip-map-2027.html)
- [Download the complete Tibet ZIP](https://github.com/Dawn-zxj/travel-map/releases/latest/download/tibet-trip-map-2027.zip)
- [Browse the Tibet data package](examples/tibet-2027/)
- [Read the English Tibet example notes](examples/tibet-2027/README.en.md)

The HTML file can be opened by double-clicking it. Places, filters, editing, itinerary selection, and embedded images work offline. The Tibet example includes an embedded NASA Blue Marble regional image for the offline map. Online tiles and newly generated road geometry still need a network connection.

### North Xinjiang example

The North Xinjiang package shows how the same framework can describe a large self-drive loop with several route sections, seasonal road notes, and a regional offline map.

- [Open the North Xinjiang single file HTML](https://github.com/Dawn-zxj/travel-map/releases/latest/download/north-xinjiang.html)
- [Download the complete North Xinjiang ZIP](https://github.com/Dawn-zxj/travel-map/releases/latest/download/north-xinjiang.zip)
- [Browse the North Xinjiang data package](examples/north-xinjiang/)
- [Read the English North Xinjiang example notes](examples/north-xinjiang/README.en.md)

## Create a map for another region

Copy the starter package and replace its data.

### Windows PowerShell

```powershell
New-Item -ItemType Directory -Force trips | Out-Null
Copy-Item -Recurse examples/starter trips/my-trip
node scripts/validate-data.mjs trips/my-trip/trip.json
node scripts/build.mjs dist/my-trip.html trips/my-trip/trip.json
```

### macOS or Linux

```sh
mkdir -p trips
cp -R examples/starter trips/my-trip
node scripts/validate-data.mjs trips/my-trip/trip.json
node scripts/build.mjs dist/my-trip.html trips/my-trip/trip.json
```

The result is a self-contained HTML file. The page code, Leaflet libraries, place data, and packaged images are embedded in the output.

## Keep the Tibet layout and interactions

Copy `examples/tibet-2027` when you want the same collapsible sidebar, filters, map controls, place cards, right-side detail panel, itinerary panel, hidden-place workflow, import and export tools, and help dialog.

Replace the data in these files.

- `trip.json` controls the title, dates, start and end defaults, map services, help text, area order, clustering, and route rules.
- `places.json` controls place names, areas, categories, priorities, coordinates, descriptions, and suggested visit time.
- `images.json` and `assets/` control place images, captions, credits, licenses, and source pages.
- `routes.json` controls the fixed reference routes shown when the page opens. It can be an empty array.
- `offlineBase` optionally embeds a real regional map image that can be redistributed.

Read [Recreate the Tibet example](docs/recreate-tibet-example.en.md) for a step-by-step guide.

## Key data fields

Every place needs `id`, `name`, `area`, `lat`, and `lng`. Store coordinates in WGS84. Set `category` to `hub` for airports, stations, and transport nodes that should appear in the start and end selectors.

Use `overnightRecommended: true` and `overnightNote` for a scenic place where staying nearby makes the route more practical. This is an area suggestion, not a hotel directory or live room inventory. A route-only transport node can use `mapVisible: false` so it remains available to route rules without adding a visible map pin.

The starter package uses WGS84, OpenStreetMap road tiles, and Esri World Imagery. The Tibet package uses AMap tiles with GCJ-02 display conversion. Keep source data and exports in WGS84.

## Main interactions

- Filter by area, category, priority, and search text.
- Show only the places in the current itinerary.
- Hide places temporarily and restore them later.
- Add, edit, move, and remove places.
- Choose start and end points.
- Plan a day-by-day timeline with start time, visit minutes, notes, and feasibility warnings.
- Drag places across days and show each day's road segments in a separate color.
- Search for a place, city, or address through the configured geocoder and add the result directly.
- Group nearby places into route calculation nodes while keeping each place in the itinerary list.
- Match generated route legs to public road geometry through OSRM when online.
- Mark scenic places where staying nearby is recommended.
- Import and export JSON, GeoJSON, KML, GPX, and CSV.
- Use the embedded regional image when the network is unavailable.

## Common commands

```sh
pnpm install
pnpm validate
pnpm build
pnpm build:starter
pnpm check
pnpm test
```

Build a different package with the second argument.

```sh
node scripts/validate-data.mjs path/to/trip.json
node scripts/build.mjs dist/other-trip.html path/to/trip.json
```

## Documentation

- [English user guide](docs/user-guide.en.md)
- [English data format](docs/data-format.en.md)
- [English guide to recreating the Tibet layout](docs/recreate-tibet-example.en.md)
- [Place research and image guide](docs/research-and-image-guide.en.md)
- [Architecture](docs/architecture.md)
- [Chinese user guide](docs/使用说明.md)
- [Chinese data format](docs/数据格式.md)

## Versioning

Releases follow semantic versioning. Patch releases such as `1.6.1` contain documentation updates, data corrections, UI refinements, and backward-compatible fixes. A new minor version is used for a backward-compatible feature that needs a new capability description. A major version is reserved for breaking changes.

The current release is [v1.8.0](https://github.com/Dawn-zxj/travel-map/releases/tag/v1.8.0). See [CHANGELOG.md](CHANGELOG.md) for release notes.

## Services and licenses

The starter package uses OpenStreetMap and Esri services. The Tibet package uses AMap services and GCJ-02 display coordinates. Generated driving routes use the public OSRM service. Check the terms, attribution requirements, coverage, and usage limits before using another provider.

The code is released under the MIT License. Example image credits and source pages are recorded in the image license documents. Image and map service licenses are separate from the code license.
