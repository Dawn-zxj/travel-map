# Travel Map · Interactive Travel Map Framework

[中文](README.md) · [User guide](docs/user-guide.en.md) · [Changelog](CHANGELOG.md) · [Latest release](https://github.com/Dawn-zxj/travel-map/releases/latest)

**Travel Map is an open-source framework for building interactive travel maps for any destination.** Winter in Tibet and Northern Xinjiang are two examples built with the same framework.

The framework handles map interactions, itinerary planning and budgeting. Configure your destination, add places and optionally include photos and suggested routes. You can then build a single HTML file that anyone can open, edit and share without changing the framework code.

**[Build your own map](#build-your-own-map)** · [View the starter template](https://github.com/Dawn-zxj/travel-map/tree/master/examples/starter) · [Download example maps](#download-example-maps)

## Download example maps

![Tibet itinerary with daily routes](docs/images/preview-route.png)

Both examples include photos, regional maps and suggested routes. The interface and example content are in Chinese.

| Example | Standalone map | Map, guide and source data |
| --- | --- | --- |
| Winter in Tibet · 66 places | [HTML](https://github.com/Dawn-zxj/travel-map/releases/latest/download/tibet-trip-map-2027.html) | [ZIP](https://github.com/Dawn-zxj/travel-map/releases/latest/download/tibet-trip-map-2027.zip) |
| Northern Xinjiang · 40 places | [HTML](https://github.com/Dawn-zxj/travel-map/releases/latest/download/north-xinjiang.html) | [ZIP](https://github.com/Dawn-zxj/travel-map/releases/latest/download/north-xinjiang.zip) |

Save the HTML file and open it in Chrome or Edge. For a ZIP, extract it first. **Upgrading from 1.x or 2.x?** Export a JSON backup from the old map, open the new map for the same region and choose Import → Replace all places. Back up named alternatives individually.

1. **Explore · 探索** — Search, filter by region, inspect photos and add stops with ＋. The moon switches to a dark map.
2. **Plan · 行程** — Choose endpoints, departure date and daily hours. Keep the current order for booked trips or generate a suggested sequence. Select a day to focus the map.
3. **Edit a stop · 交通与费用** — Set inbound transport and travel time, overnight location and group costs. The budget panel splits expenses across travelers and handles the return trip.
4. **Preview · 预览** — View the map, share a standalone HTML copy or print to PDF. Export JSON to restore your edits.

![Northern Xinjiang in dark mode](docs/images/preview-dark.png)

## Know what is estimated

Driving uses road geometry when available. Dashed driving legs are estimates. Walking, cycling, bus, train, flight and ferry legs use straight lines. Enter your own durations to include connections. Check schedules, prices, weather, access and opening notices with the operator. Community hours cannot confirm admission.

Edits live in this browser. File moves, storage limits and clearing site data can affect them. In Help, select **仅本地模式** to disable online lookups and map tiles. Shared HTML starts in this mode. Reduced sharing strips personal photos, stop notes, hotel names and costs. It retains coordinates, hidden places, place descriptions and lodging locations.

## Build your own map

Download the [source](https://github.com/Dawn-zxj/travel-map/archive/refs/heads/master.zip). Use Node.js 20+ and pnpm 10 in the repository root.

```sh
pnpm install --frozen-lockfile
pnpm build:starter
```

Open `dist/starter.html`. Copy `examples/starter` to `examples/my-trip`. Give `trip.json` a unique ID and storage key. Supply WGS84 coordinates in `places.json`, optional routes in `routes.json` and credited local images through `images.json` and `assets/`.

```sh
node scripts/validate-data.mjs examples/my-trip/trip.json
node scripts/build.mjs dist/my-trip.html examples/my-trip/trip.json
```

Use `pnpm build` and `pnpm build:north-xinjiang` for the two examples. Run `pnpm check`, `pnpm test:v3` for deterministic browser checks, or `pnpm test` for the full suite with network access. Install Chrome or set `CHROME_PATH`. Packaging requires Python 3.

[Data format](docs/data-format.en.md) · [Build a complete example](docs/recreate-tibet-example.en.md) · [Research and images](docs/research-and-image-guide.en.md) · [Publication checklist](docs/publication-checklist.md)

## Attribution

[MIT](LICENSE) covers the code. Consult the [Tibet](docs/图片来源与许可.md) and [Xinjiang](docs/图片来源与许可-北疆.md) credits for individual images. Online services receive relevant queries or coordinates. Review tile and search provider terms, [OSRM](https://project-osrm.org/), [Open-Meteo](https://open-meteo.com/en/terms) and [OpenStreetMap](https://www.openstreetmap.org/copyright) before deploying publicly or commercially.
