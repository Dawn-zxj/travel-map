# Tibet Travel Map Example

This package shows how research about a region, its scenic places, images, route sections, and travel cautions can become an interactive map.

## Downloads

- [Open the Tibet single file HTML](https://github.com/Dawn-zxj/travel-map/releases/latest/download/tibet-trip-map-2027.html)
- [Download the complete Tibet ZIP](https://github.com/Dawn-zxj/travel-map/releases/latest/download/tibet-trip-map-2027.zip)

## Package contents

- `trip.json` contains page metadata, map services, defaults, help text, clustering, and route rules.
- `places.json` contains 66 places with coordinates, categories, priorities, notes, and selected scenic overnight recommendations.
- `routes.json` contains fixed reference routes shown at startup.
- `images.json` contains image captions, credits, licenses, and source pages.
- `assets/offline-map.webp` contains the embedded NASA Blue Marble terrain image.
- `assets/images/` contains the WebP images embedded into the final HTML.

The package stores place and export coordinates in WGS84. AMap and GCJ-02 are used only for the Tibet display layer. For an international region, start from `examples/starter` and use WGS84 with a suitable map provider.

The page has a collapsible sidebar and opens desktop place details in a right-side panel. Phones use the bottom sheet. The itinerary panel supports day planning, feasibility warnings, cross-day drag and drop, overnight hints, and day-colored routes. Configure `map.geocoder` in `trip.json` to search and add a place from the editor.

The offline map, place data, fixed routes, filters, editing, and embedded images work without a network. Online basemaps and newly generated road geometry need a network connection.

Build from the repository root.

```sh
pnpm build:tibet
```

See [Recreate the Tibet example](../../docs/recreate-tibet-example.en.md) when adapting this package to another region.
For agent research and image sourcing, use the [place research and image guide](../../docs/research-and-image-guide.en.md).

## Plan a trip in 3.0

Open Plan (行程) after selecting stops. Set transport, travel minutes and lodging in 交通与费用. Use 预算与返程 for group spending and the final leg. Export JSON before changing versions. [User guide](../../docs/user-guide.en.md)
