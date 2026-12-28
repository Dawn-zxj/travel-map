# Changelog

## 3.0.0

- Added light and dark themes, per-stop transportation, manual travel times, order pins, lodging waypoints and return-only days.
- Added group budgets, photo compression, optional weather and opening information, local-only mode and reduced HTML sharing.
- Split the application into focused modules. Added validation, mobile, privacy, scheduling and backup regression checks.
- Retained older JSON imports. Back up each plan before switching files. Community hours and approximate legs require independent verification.
- Aligned ZIP paths with documentation and excluded unrelated local exports.

## 2.0.0

- Added Explore, Plan and Preview views, a resizable mobile drawer, localized map labels and a redesigned travel atlas palette.
- Unified route legs, daily totals and stop order. Added day and time locks, configurable schedules, conflict checks and visit duration ranges.
- Preserved manual edits during optimization and reload. Fixed cross-day moves, markerless details, empty filters and accidental geocoder replacements.
- Added local plan comparison, session undo and redo, cached routes, shareable HTML snapshots and printable itineraries.
- Kept 1.x JSON import support. Back up the previous file before switching paths. Shared HTML includes hidden places and notes.

## 1.8.2

- Switched the latest release badge to a working SVG endpoint.

## 1.8.1

- Fixed the desktop sidebar toggle overlapping Leaflet zoom controls.
- Kept the map basemap controls visible when the desktop place detail panel is open.
- Fixed the latest release badge URL and removed the duplicate quick Tibet download block from the READMEs.

## 1.8.0

- Added a collapsible desktop sidebar so wide maps can use more horizontal space.
- Moved desktop place details into a scrollable right-side panel while keeping the mobile bottom sheet.
- Added reusable Chinese and English guides for place research, source verification, image licensing, and agent output templates.
- Put the main feature overview and example download links near the top of both READMEs.
- Included the new research guides in example release ZIP files.

## 1.7.0

- Added day-based itinerary cards with start times, visit minutes, notes, distance, driving time, end times, and feasibility warnings.
- Added cross-day drag and drop, automatic day assignment, overnight suggestions at day endings, and day-colored custom route segments.
- Kept the legacy `itinerary` ID array and added `itineraryPlan` for detailed day assignments.
- Added configurable Nominatim, Photon, and AMap-compatible geocoding search with fill and direct-add actions.
- Stored geocoding source, query, and timestamp metadata on places and included the fields in exports.
- Updated the starter, Tibet, and North Xinjiang packages and the Chinese and English guides.

## 1.6.1

- Added English README, user guide, data format guide, and Tibet recreation guide.
- Added English notes for the starter, Tibet, and North Xinjiang example packages.
- Documented semantic versioning for future releases.
- Added scenic overnight recommendations attached to places instead of maintaining separate lodging pins.
- Published a new `v1.6.1` release without changing the existing data package format.

## 1.6.0

- Added embedded regional offline maps based on real terrain or map imagery.
- Improved international map configuration with WGS84 and provider-specific display conversion.
- Added the North Xinjiang example package.

## Version policy

- Patch releases such as `1.6.1` contain backward-compatible documentation updates, data corrections, UI refinements, and fixes.
- Minor releases add backward-compatible capabilities that need a new feature description.
- Major releases are reserved for breaking changes to the data package or build interface.
