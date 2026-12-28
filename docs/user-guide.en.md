# Travel Map User Guide

## Open a map

Run `pnpm build`, then open the generated file in `dist/`. A built file contains the page code, place data, route data, and packaged images.

The Tibet and North Xinjiang examples include an embedded regional image. When online tiles fail or the browser is offline, the page can switch to this image for an area overview. New road geometry and online satellite or road tiles need a network connection.

## Explore places

Use the area tabs, category chips, priority filter, and search box to narrow the list. Select a card or a map pin to open its details. On desktop, the detail surface opens on the right side of the map. On a phone, it uses the bottom sheet. The top-left map button collapses the sidebar on a wide screen. Nearby pins combine into a count marker while zoomed out. The clustering threshold is configured in the page code and does not remove place records.

## Build an itinerary

1. Click the plus button on a place card or in a place detail panel.
2. Open **My itinerary**.
3. Choose an arrival point and a final point when needed.
4. Reorder places manually or click **Generate recommended route**.
5. The planner keeps individual visits and intermediate waypoints in the same route used for the map and daily totals. Set a time or day to lock it. Re-optimizing changes the order within days. Auto-plan can move visits without a fixed day. Day tabs focus the map. On mobile, tap or drag the panel handle to change its height.

Use the comparison panel to save named alternatives in this browser. They reference the current places. Undo and redo apply to this session only. Share HTML exports all places, including hidden places, the active itinerary, notes and matched roads. Check for private details before sharing. Other saved plans are excluded. Print the daily itinerary to save a PDF. For upgrades, export a JSON backup and import it in replacement mode. Check old manual times because earlier files may lack lock metadata.

Use **Auto-plan by day** to split the selected places using the trip package's daily capacity. Each day shows distance, driving time, visit time, expected start and end time, and a warning when the total exceeds the available minutes. Change a start time or visit duration directly in the card. Drag a place to another day, or use its day selector. Road segments use a different color for each day.

When online, each route leg is sent to the public OSRM service and drawn along available roads. If a leg cannot be matched, the map keeps a dashed straight-line fallback and preserves the route order.

Places marked **Stay nearby** are scenic areas where an overnight stay can reduce backtracking. The note comes from the data package. It does not represent a hotel search, price, availability, or a reservation.

## Hide a place

Use the hide button on a card or in the place details. Hidden places are removed from the normal list and map view. Enable **Show hidden** to restore one. Hiding a place also removes it from the current itinerary if it was selected.

## Edit and add places

Enable edit mode to drag a pin or open the place editor. You can change the name, area, category, priority, coordinates, visit time, notes, image-related metadata, and overnight recommendation. Add a place by clicking **Add place**, then clicking the map.

Coordinates entered in the editor are WGS84. A China-specific map provider can convert them at display time when the trip package sets `coordinateSystem` to `gcj02`.

The editor's **Search place coordinates** box uses `map.geocoder`. Search results can fill the form or create a place immediately. The saved place records the provider, search query, and timestamp. Search is unavailable offline and depends on the configured provider's CORS and usage policy.

Use the [place research and image guide](research-and-image-guide.en.md) when an agent is collecting a new region. It defines the place fields, source checks, image licensing records, local image layout, and a reusable task prompt.

## Save and transfer work

Edits are saved in the current browser profile. Use the JSON backup export before moving to another browser or computer. JSON import restores places, hidden state, itinerary selections, endpoints, and the generated route state.

GeoJSON, KML, GPX, and CSV exports are useful for continuing work in another map or GIS tool. Keep the original JSON backup when you want to restore all application fields.

## Offline limits

The embedded regional image, place records, fixed reference routes, filters, editing, and exports work without a network. Online basemaps, new OSRM route requests, and external map search links require a network connection. The embedded image is intended for orientation and does not replace live navigation.

## Create a new region

Start with `examples/starter` for a new region. Copy `examples/tibet-2027` when you want the Tibet layout and interactions. The travel package controls the content through `trip.json`, `places.json`, `routes.json`, `images.json`, and `assets/`.

Validate and build the package before sharing it.

```sh
node scripts/validate-data.mjs path/to/trip.json
node scripts/build.mjs dist/my-trip.html path/to/trip.json
```

