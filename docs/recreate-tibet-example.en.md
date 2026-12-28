# Recreate the Tibet Example Layout

This guide explains how to keep the Tibet example's page layout and interactions while replacing its travel content with another region.

## 1. Copy the package

```sh
cp -R examples/tibet-2027 trips/my-trip
```

On Windows PowerShell use `Copy-Item -Recurse examples/tibet-2027 trips/my-trip`.

## 2. Replace trip metadata

Edit `trips/my-trip/trip.json`.

- Change `id`, `title`, `eyebrow`, `dates`, `dateLabel`, `route`, and `note`.
- Set `storageKey` to a new value so browser edits from another map are not mixed into this map.
- Set `defaultStart`, `defaultEnd`, and `endpointOrder` to IDs in the new place file.
- Replace `areaOrder` and `areaLabels` with the areas used by the new region.
- Set `map.provider`, `coordinateSystem`, tile layers, center, and zoom.
- Replace the `help` sections with instructions for the new trip.

## 3. Replace places

Edit `places.json` and keep every `id` unique. Use WGS84 coordinates. Keep the category keys used by the page unless you also change the category definitions in `src/app.js`.

Use `category: "hub"` for airports, stations, and transport nodes needed by the route planner. Use `overnightRecommended` on scenic places where staying nearby is more practical than returning to a city. Use `mapVisible: false` for route-only nodes that should not appear as pins.

Set `planner.tripDays`, `dayStartTime`, `dailyAvailableMin`, and `defaultStayMin` to enable the day timeline. The itinerary dialog keeps the same Tibet layout while adding daily cards, feasibility checks, cross-day drag and drop, and day-colored road segments. Add `map.geocoder` to let users search and add places from the editor.

## 4. Configure route grouping

Update the `planner` section after the new places are in place.

- `areaOrder` gives the default cross-area order.
- `startAreaOrders` changes that order for different starting areas.
- `defaultClusterRadiusKm` combines nearby places when no area-specific rule exists.
- `clusterRules` defines a local anchor and radius for a specific area.
- `areaProfiles` defines entry points, route waypoints, and return segments.
- `skipAfterWhenEndAreaIn` or `skipAfterWhenEndId` removes a return segment when the selected endpoint makes it unnecessary.

The route planner can repeat a city waypoint. This allows a route such as a lake excursion, return to the city, and a later trip to another region.

## 5. Add images and an offline map

Put WebP images in `assets/images/` and register them in `images.json`. Keep source pages, credits, and licenses.

For an offline regional map, add a real map or terrain image to `assets/`, then configure `offlineBase` with its WGS84 bounds and attribution. Use an image that can legally be redistributed. Do not use a hand-drawn placeholder as the map source.

## 6. Validate and build

```sh
node scripts/validate-data.mjs trips/my-trip/trip.json
node scripts/build.mjs dist/my-trip.html trips/my-trip/trip.json
```

Open the generated HTML and check the first view, filters, map pins, place details, start and end selectors, route order, road matching, offline map, image credits, and hidden route-only nodes.

## 7. Keep the interaction design

The layout and interactions come from `src/template.html`, `src/styles.css`, and `src/app.js`. Data packages should be enough for regional customization. Edit those source files only when the shared product behavior or visual design needs to change for every example.

## 3.0 verification

Use a unique storage key. Build the region and test at 360 px and desktop widths in both themes. Try an overnight, two travel modes and a return day. Check no route enters an unplanned destination. Export a reduced HTML share and inspect its coordinates and descriptions before publication. Test without a connection. See [the data format](data-format.en.md) for optional opening feeds.
