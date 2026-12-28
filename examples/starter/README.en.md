# Minimal Travel Map Starter

This is a region-neutral data package. Copy the entire `starter` directory, then edit `trip.json` and `places.json`.

The starter uses WGS84 coordinates, OpenStreetMap road tiles, and Esri World Imagery. Map services, search links, and the map view are configured in `trip.json`.

```sh
node scripts/validate-data.mjs examples/starter/trip.json
node scripts/build.mjs dist/my-trip.html examples/starter/trip.json
```

The starter has no embedded images and no fixed reference routes. Add image records to `images.json` and files under `assets/images/` when needed. Add fixed routes to `routes.json` when the map should show a reference route at startup.

Copy `examples/tibet-2027` when you want the Tibet example's layout and interactions. Read [Recreate the Tibet example](../../docs/recreate-tibet-example.en.md) before replacing its data.

## Plan a trip in 3.0

Open Plan (行程) after selecting stops. Set transport, travel minutes and lodging in 交通与费用. Use 预算与返程 for group spending and the final leg. Export JSON before changing versions. [User guide](../../docs/user-guide.en.md)
