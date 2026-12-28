# Travel Map 3.0 user guide

[Home](../README.en.md) · [中文](使用说明.md) · [Create a destination](recreate-tibet-example.en.md)

Open the downloaded HTML in a current Chrome or Edge browser. Extract ZIP files first. If a chat app shows a static preview, open the file in a browser that runs local HTML. The moon toggles the night theme.

## Try a two-day trip

Use the Northern Xinjiang example. These times and prices are sample inputs. To avoid network requests, open Help (使用说明) and tick 仅本地模式.

1. In Explore (探索), search for 新疆国际大巴扎. Select ＋, then Plan (行程). Keep the airport endpoints.
2. Open 日程设置, choose two days and an 08:30 start. Set the stay to 150 minutes.
3. Open 交通与费用. Select bus, enter 90 minutes, ¥80 transport and ¥40 admission for the group. Tick 游览后过夜 and enter ¥300 for a nearby room.
4. Expand 预算与返程. Set two travelers, a ¥480 budget and ¥20 in extras. Enter 45 minutes and ¥60 for the return.
5. Generate the trip and reopen Plan. Day one runs 08:30–12:30 and day two 08:30–09:15. The total is ¥500, or ¥250 each, ¥20 over budget. Extras count once across the trip.
6. Change the first appointment to 09:00. The estimated arrival is 10:00, so a warning appears. Unlock it or use Undo.

## Explore and edit

Search, region and type filters combine. Clear filters or show hidden places if a stop is missing. Click a card or marker for details. Add a pin by choosing 添加 and clicking the map. In edit mode, drag pins to correct coordinates. Adding a search result directly creates a new place. Filling an existing form asks for confirmation.

A place can have one personal JPEG, PNG or WebP up to 20 MB. The browser compresses it locally. You can also add posted opening hours and a notice link. Hiding a place removes it from the current plan. Unhide and select it again to restore it.

On mobile, drag or tap the sheet handle. Preview (预览) expands the map. Use Tab, Enter, Esc, Ctrl/Command + Z and Ctrl/Command + Shift + Z on desktop.

## Plan and compare

- First generation suggests an order and assigns days. Tick 保留当前顺序 to retain your sequence, or pin an individual stop. Subsequent optimization stays within each day. Use arrows, drag a stop before another, or select a day. A cross-day move locks its date.
- 自动按天安排 replans unlocked days. Editing a start time locks the appointment. Earlier arrivals add waiting time. Later arrivals produce a conflict. Clear the stay field to restore the default. Easy, balanced and fast presets allow 7, 9 and 11 hours per day.
- The D1, D2 tabs isolate a day. Totals include transfers and waiting. Check warnings for midnight crossings, insufficient time and returns beyond the trip.
- Inbound travel settings move with the destination. Review them after reordering. Without a start point the first stop has no inbound leg. Enter the whole travel duration including connections. Matched drives follow roads. Dashed drives use 1.3 times straight-line distance. Other modes use distance and assumed speed, shown as dotted lines.
- An explicit overnight stay moves the next stop to the next day when possible. A different lodging location adds an evening drive. A final overnight with a return leg creates a return day. Check fixed dates if there is a conflict.
- Enter all costs for the group in CNY. A zero budget disables the limit. Named alternatives share the current place library. Save each as a separate backup by loading it and exporting JSON.

## Backup and sharing

Export JSON before changing browser, path or version. In the new map for the same region, choose 导入 and 替换全部地点. Old plans default to driving and zero costs. Append imports places only. KML, GPX and GeoJSON exchange points. CSV is export-only. Printing includes notes, lodging and totals.

Browser storage is local, limited and dependent on file access. Export immediately if saving fails. History lasts for the current session. An HTML share is independently editable and starts in local-only mode. Reduced sharing removes personal photos, stop notes, hotel names and amounts. Hidden points, locations, dates, descriptions and links remain. Inspect it before sending and open HTML only from trusted sources.

## Online services

The offline base toggle changes the map layer. The separate local-only option disables application network requests. External links still open other sites. The starter has no embedded base and can show points and lines on a blank grid.

Online tiles request the visible region, geocoding sends a query and driving routes send coordinates to OSRM. Weather requests send coordinates to Open-Meteo for the coming week in local time. Opening-hours requests query Overpass for a unique nearby OpenStreetMap name match. A configured status feed can supply an operating status updated within the last hour. Missing, outdated or ambiguous information cannot establish access. Verify actual conditions with the operator.
