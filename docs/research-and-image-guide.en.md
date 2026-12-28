# Place Research and Image Resource Guide

This guide turns an agent's travel research into a reusable package for the map. Each place should be easy to locate, compare, schedule, and verify.

## 1. Define the research scope

Before searching, write down the region boundary, travel dates, transport mode, preferred scenery, daily driving limit, and any altitude, weather, or road constraints. Keep airports, stations, and city centers that are needed by the route planner as transport nodes.

## 2. Research places

### Build a candidate list

Use consistent queries for every candidate.

```text
region + place + official
region + place + opening hours / reservation / ticket
region + place + transport / driving / public transport
region + place + season / weather / road closure
region + place + lodging / nearest town
```

Use official scenic area pages, government or tourism boards, transport authorities, national parks, and museums first. Blogs and travel platforms are useful for discovery. Verify opening status, reservations, roads, and safety details with a primary source.

### Write one normalized place record

```json
{
  "id": "example-viewpoint",
  "name": "Example viewpoint",
  "area": "Example region",
  "category": "must",
  "priority": "首选",
  "lat": 30.123456,
  "lng": 90.654321,
  "stay": "2–3 hours",
  "route": "About 70 km from the nearest town",
  "description": "What visitors see and when the place is most useful.",
  "winter": "Check road access and reservations before departure.",
  "source": "https://example.com/official-page",
  "overnightRecommended": false,
  "overnightNote": ""
}
```

- Keep `id` stable because images, routes, and exports reference it.
- Store `lat` and `lng` in WGS84. Verify geocoded coordinates against a map and the official location description.
- Use the built-in category keys `must`, `photo`, `seasonal`, `remote`, `hub`, and `custom`.
- Use the current priority values `首选`, `可加`, `慎选`, and `参考`, or keep the same keys while localizing the labels in the UI.
- Write `stay` in a form that can be estimated, such as `30 minutes`, `2–3 hours`, or `half day`.
- Use `route` for a relative location and road direction. Do not present an unverified static value as live navigation.
- Use `winter` for seasonal access, reservations, border permits, road, weather, or altitude notes.
- Set `overnightRecommended: true` only when staying near the scenic area makes the itinerary more practical. Explain the reason in `overnightNote`.
- Use `mapVisible: false` for a route-only node that should remain in planning rules without a visible pin.

### Cross-check before publishing

Check that the name and coordinate refer to the same place, the entrance and viewpoint were not confused with the nearest town, important access notes have a source and date, visit time matches the scale of the site, and high-risk locations are not automatically marked as first choice or overnight stops.

## 3. Find reusable image resources

The builder embeds images into the HTML. Download images into `assets/images/` and register them in `images.json`. Do not rely on remote hotlinks.

### Prefer sources with clear reuse rights

1. Wikimedia Commons files with an explicit author and license, especially CC BY, CC BY-SA, or Public Domain.
2. Official tourism or scenic area images with clear reuse permission.
3. Other image libraries that publish an explicit license and original source page.

Do not package search thumbnails, social media images, travel platform images, or files with no reuse terms. A link to a search result does not replace a license check.

### Record attribution for every image

```json
{
  "example-viewpoint": [
    {
      "src": "images/example-viewpoint__0.webp",
      "caption": "Example viewpoint at sunrise",
      "credit": "Author name",
      "license": "CC BY-SA 4.0",
      "source": "https://commons.wikimedia.org/wiki/File:Example.jpg"
    }
  ]
}
```

Use a local path under `assets/`, a useful caption, the original author or institution, the formal license name, and the original file or official image page. Do not link only to a search results page.

### Keep images consistent

For the sidebar cards, right detail panel, and mobile sheet, 640×360 WebP is a good default. Start with one representative image per place. Add a second image only when comparing seasons, viewpoints, or light conditions materially helps the decision. Too many images make the single-file output larger and reduce scanability.

### Image checklist

- The image shows the intended place, not a namesake or nearby region.
- Author, license, and original page are recorded.
- The file can legally be redistributed with the project.
- The file lives under `assets/images/` and is not hotlinked.
- The crop still shows the main landscape clearly.
- The caption does not overstate season, weather, or access status.

## 4. Agent task template

```text
Create a travel map package for [REGION] for [DATES]. The transport mode is [MODE]. Priorities are [PREFERENCES].

First, list candidate places and classify them as first choice, optional, caution, or reference.
Second, output places.json records with id, name, area, category, priority, lat, lng, stay, route, description, winter, and source.
Third, verify official access, reservations, road conditions, seasonal limits, and the nearest practical lodging area.
Fourth, find representative images that can be redistributed. Output images.json with src, caption, credit, license, and source.
Fifth, check coordinates, sources, licenses, and file paths, then run validate-data.mjs and build.mjs.

Do not present unsourced claims as facts. Do not use images without redistribution terms. Do not write hotel availability or live navigation claims into static place data.
```

## 5. Validate and build

```sh
node scripts/validate-data.mjs path/to/trip.json
node scripts/build.mjs dist/my-trip.html path/to/trip.json
```

Open the generated HTML and check the place count, image credits, source links, filters, right detail panel, day itinerary, and offline map. Keep image licenses and data sources in the package documentation so another agent can update it safely.

## Opening information and user photos

Prefer the operator’s announcement and record its effective dates. Use `hoursUrl` for the notice and `hours` for a dated summary. Test stale or missing feed timestamps before publishing. Community records are a secondary reference. Personal photos are stored in the local backup. Get permission before redistributing photos or an HTML snapshot.
