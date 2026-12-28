# Travel Package Data Format

A travel package keeps regional content separate from the reusable page code. Copy `examples/starter` and edit the JSON files for a new map.

## Files

| File | Required | Purpose |
|---|---:|---|
| `trip.json` | Yes | Page metadata, map services, defaults, help text, and route rules |
| `places.json` | Yes | Place records, coordinates, categories, notes, and overnight hints |
| `routes.json` | No | Fixed reference routes shown when the page opens |
| `images.json` | No | Image paths, captions, credits, licenses, and source pages |
| `assets/` | No | Images and an optional embedded regional map |

## Place records

Every place needs a stable `id`, `name`, `area`, `lat`, and `lng`.

```json
{
  "id": "lake-viewpoint",
  "name": "Lake viewpoint",
  "area": "Lake district",
  "category": "must",
  "priority": "首选",
  "lat": 30.123456,
  "lng": 90.654321,
  "stay": "2–4 hours",
  "route": "About 70 km from the nearest town",
  "description": "A short description of the view and visit conditions.",
  "winter": "Check access and weather before departure.",
  "overnightRecommended": true,
  "overnightNote": "Stay near the scenic area when visiting at sunset and sunrise."
}
```

The built-in category keys are `must`, `photo`, `seasonal`, `remote`, `hub`, and `custom`. The priority values used by the current UI are `首选`, `可加`, `慎选`, and `参考`. A custom data package can keep these values or provide its own localized place content while preserving the category keys.

Set `category` to `hub` for an airport, station, city center, or other transport node that should appear in the start and end selectors. A hub does not automatically mean that it is a lodging point.

Set `overnightRecommended` to `true` when the scenic area is a sensible place to stay nearby. Add `overnightNote` with the reason and any seasonal limitation. This field is a planning hint. It is not a hotel inventory, a reservation, or a live availability check.

Set `mapVisible` to `false` for a route-only node that should remain available to route rules without showing a map pin. It still remains in the data package and can still be used as a start, end, or route waypoint.

## Trip configuration

```json
{
  "id": "my-trip",
  "title": "My travel map",
  "dates": "2027.05.01–05.07",
  "storageKey": "my-trip-v1",
  "defaultStart": "start",
  "defaultEnd": "end",
  "areaOrder": ["City", "Outdoors"],
  "endpointOrder": ["start", "end"],
  "map": {
    "provider": "osm",
    "coordinateSystem": "wgs84",
    "center": [30, 110],
    "zoom": 6,
    "minZoom": 3,
    "maxZoom": 18
  },
  "planner": {
    "areaOrder": ["City", "Outdoors"],
    "defaultClusterRadiusKm": 10
  }
}
```

`map.center` uses WGS84 latitude and longitude. Use `wgs84` for OpenStreetMap, Esri, and most international providers. Use `gcj02` only when the selected China map provider requires it. Source data and exports remain WGS84.

`baseLayers.road` and `baseLayers.satellite` accept Leaflet tile layer definitions. Use a `layers` array when an imagery layer needs a separate label layer. Keep provider attribution in the configuration.

Add `map.geocoder` when the editor should search places through a geocoding service.

```json
{
  "map": {
    "geocoder": {
      "provider": "nominatim",
      "urlTemplate": "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&accept-language={lang}&q={query}",
      "attribution": "Nominatim / OpenStreetMap"
    }
  }
}
```

The built-in normalizers understand Nominatim, Photon, and AMap-compatible `amap` or `gaode` responses. Search requires a network connection. Check provider CORS behavior, rate limits, attribution, and terms before publishing a package. A selected result stores `coordinateSource`, `geocodedQuery`, and `geocodedAt` on the place record.

Set `planner.tripDays`, `dayStartTime`, `dailyAvailableMin`, and `defaultStayMin` to provide day-planning defaults. The itinerary panel calculates travel time, visit time, distance, start and end times, and feasibility warnings for each day. Users can edit a place's start time, visit minutes, and note, or drag it to another day.

The legacy `itinerary` string ID array remains available for compatibility. Detailed day assignments are stored in `itineraryPlan`.

```json
{
  "itineraryPlan": [
    {
      "placeId": "lake-viewpoint",
      "day": 1,
      "order": 0,
      "startTime": "09:00",
      "stayMin": 120,
      "transportFromPrevious": "car",
      "note": "Wait for morning mist",
      "locked": false
    }
  ]
}
```

## Offline regional map

```json
{
  "offlineBase": {
    "src": "offline-map.webp",
    "bounds": [[41.2, 78.8], [50.0, 92.4]],
    "attribution": "Map source and license",
    "opacity": 1
  }
}
```

The image must live inside the package `assets/` directory. `bounds` contains the southwest and northeast WGS84 corners. Use a real map or terrain image that can legally be redistributed and that has been georeferenced to the declared bounds. The build embeds the image into the single HTML file.

## Route planning rules

`planner.areaOrder` controls the default order of areas. `startAreaOrders` can provide a different order for each starting area. `defaultClusterRadiusKm` and `clusterRules` combine nearby places into route calculation nodes.

`areaProfiles` can define entry anchors, route waypoints, exit anchors, and return waypoints. A profile can repeat a city waypoint when a route needs to return to the city before visiting another area. Use `skipAfterWhenEndAreaIn` or `skipAfterWhenEndId` when a return segment should be omitted for a particular endpoint.

The planner returns route nodes and place order. `src/routes.js` then asks OSRM for road geometry when online. If the service fails, the map keeps a straight-line fallback.

## Images

`images.json` is keyed by place ID.

```json
{
  "lake-viewpoint": [
    {
      "src": "images/lake-viewpoint.webp",
      "caption": "Lake viewpoint at sunrise",
      "credit": "Photographer name",
      "license": "CC BY-SA 4.0",
      "source": "https://commons.wikimedia.org/"
    }
  ]
}
```

Keep the author, license, and source page for every public image. The build embeds the image bytes, so the output HTML does not depend on the local image path.

## Validate and build

```sh
node scripts/validate-data.mjs path/to/trip.json
node scripts/build.mjs dist/my-trip.html path/to/trip.json
```

## Version 2.0 duration fields

Optional numeric `stayMin`, `stayMax` and `recommendedStay` values use minutes. The scheduler next tries the localized `stay` label, then `planner.defaultStayMin`. Manual duration edits take precedence.

## 3.0 place data and backup fields

In `places.json`, optional `hours` is a note of up to 180 characters. `hoursUrl` links to an operator notice. `statusUrl` points to a trusted public HTTPS JSON feed with CORS for local files. Do not embed credentials. The feed must return a status of `open`, `closed` or `unknown` with a timestamp including its time zone. The timestamp below illustrates the format. Data over an hour old or dated in the future yields unknown. Without a feed, the app requests nearby community hours and requires one exact name match. It never infers live access from hours.

```json
{"status":"unknown","hours":"09:00–17:00","updatedAt":"2026-12-01T09:15:00+08:00"}
```

The following is a fragment of a v3 JSON **backup**. Use the real ID of an existing place. The application derives arrival, day totals and conflicts on load. The region package supplies defaults separately through `trip.json`.

```json
{
  "version": 3,
  "settings": {
    "date": "2027-06-01", "days": 2, "start": "08:30", "limit": 540,
    "pace": "balanced", "people": 2, "budget": 480, "extras": 20,
    "returnMode": "bus", "returnMin": 45, "returnFare": 60,
    "preserveOrder": true, "offline": true
  },
  "itineraryPlan": [{
    "placeId": "grand-bazaar", "day": 1, "order": 0, "stayMin": 150,
    "startTime": "10:00", "locked": false, "fixedDay": false, "pinned": true,
    "transportFromPrevious": "bus", "travelMin": 90, "fare": 80, "cost": 40,
    "sleep": true, "hotelId": "", "hotel": "", "room": 300, "note": ""
  }]
}
```

Day numbers start at 1. Order starts at 0 within a day. `locked` fixes time, `fixedDay` fixes day, `pinned` fixes position during optimization. All durations are minutes. Zero inbound or return minutes requests an estimate. `hotelId` references an existing place. An empty ID means lodging near the stop. Costs are group totals in CNY. `photo` on a backed-up place is a compressed data URL. Public images belong in `images.json` with credits.

| Mode | car | walk | bicycle | bus | train | flight | ferry |
| --- | --- | --- | --- | --- | --- | --- | --- |
| km/h | OSRM / 50 | 4 | 15 | 35 | 140 | 700 | 26 |
