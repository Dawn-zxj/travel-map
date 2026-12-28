  function markerIconFor(p) {
    const meta = CATEGORY[p.category] || CATEGORY.custom;
    const isHub = p.category === 'hub';
    const size = isHub ? 28 : 34;
    const topClass = p.priority === '首选' ? ' is-top' : '';
    let orderBadge = '';
    if (state.routeGenerated && state.itinerary.length) {
      const order = state.itinerary.indexOf(p.id);
      if (order >= 0) orderBadge = `<span class="order-badge" title="自选路线第 ${order + 1} 站">${order + 1}</span>`;
      else if (p.id === state.tripStart) orderBadge = `<span class="order-badge endpoint">${state.tripEnd === p.id ? '环' : '起'}</span>`;
      else if (p.id === state.tripEnd) orderBadge = '<span class="order-badge endpoint end">终</span>';
    }
    const booked = state.itineraryPlan.some(e => e.sleep && (e.hotelId || e.placeId) === p.id);
    const overnightBadge = booked ? '<span class="overnight-pin booked" title="已安排过夜">宿</span>' : p.overnightRecommended ? '<span class="overnight-pin" title="建议在景点周边住宿">宿</span>' : '';
    const html = `<div class="trip-pin${isHub ? ' is-hub' : ''}${topClass}" style="--pin-color:${meta.color}"><span class="pin-glyph">${meta.glyph}</span>${overnightBadge}${orderBadge}</div>`;
    return L.divIcon({
      className: 'trip-div-icon',
      html,
      iconSize: [size, size + 8],
      iconAnchor: [size / 2, size + 3],
      popupAnchor: [0, -(size + 1)],
      tooltipAnchor: [0, -(size + 4)]
    });
  }

  function clusterIconFor(cluster) {
    const count = cluster.getChildCount();
    const size = count < 10 ? 36 : count < 25 ? 44 : 52;
    return L.divIcon({
      className: 'trip-cluster-wrap',
      html: `<div class="trip-cluster"><span>${count}</span></div>`,
      iconSize: [size, size]
    });
  }

  function renderMarkers(visible) {
    visible = visible.filter((p) => !p.hidden && p.mapVisible !== false);
    if (state.routeGenerated && ui.selectedOnly) {
      const stays = state.itineraryPlan.filter(e => e.sleep && e.hotelId).map(e => e.hotelId);
      for (const id of [state.tripStart, state.tripEnd, ...stays]) {
        const endpoint = placeById(id);
        if (endpoint && !endpoint.hidden && !visible.includes(endpoint)) visible.push(endpoint);
      }
    }
    if (clusterLayer) {
      map.removeLayer(clusterLayer);
      clusterLayer = null;
    }
    markerMap.clear();
    clusterLayer = L.markerClusterGroup({
      showCoverageOnHover: false,
      zoomToBoundsOnClick: true,
      spiderfyOnMaxZoom: true,
      removeOutsideVisibleBounds: true,
      animate: true,
      // Open selected stops immediately. For the complete map, the smaller
      // radius and earlier cutoff let nearby points separate at medium zoom.
      maxClusterRadius: ui.selectedOnly ? 0 : (zoom) => {
        if (zoom >= 11) return 16;
        if (zoom >= 9) return 26;
        return 36;
      },
      disableClusteringAtZoom: ui.selectedOnly ? 0 : 12,
      iconCreateFunction: clusterIconFor
    });
    const markers = [];
    for (const p of visible) {
      const [displayLat, displayLng] = toMapCoordinates(p.lat, p.lng);
      const marker = L.marker([displayLat, displayLng], {
        icon: markerIconFor(p),
        draggable: ui.editMode,
        riseOnHover: true,
        riseOffset: 300,
        title: p.name,
        alt: p.name,
        keyboard: true
      });
      const thumb = imagesFor(p)[0];
      const tip = thumb ? `<img class="tip-photo" alt="" src="${esc(thumb.src)}">${esc(p.name)}` : esc(p.name);
      marker.bindTooltip(tip, {
        direction: 'top',
        offset: [0, p.category === 'hub' ? -25 : -31],
        opacity: 1,
        className: 'trip-tooltip'
      });
      marker.on('mouseover', () => highlightCard(p.id));
      marker.on('mouseout', () => highlightCard(dom.placeDetailPanel.dataset.placeId));
      marker.on('click', () => {
        if (ui.addMode) return;
        if (isMobile()) showSheet(p.id);
        else openPlaceDetail(p.id);
      });
      marker.on('dragend', () => {
        const ll = marker.getLatLng();
        const [wgsLat, wgsLng] = fromMapCoordinates(ll.lat, ll.lng);
        p.lat = round6(wgsLat);
        p.lng = round6(wgsLng);
        saveState();
        if (dom.placeDetailPanel && !dom.placeDetailPanel.hidden && dom.placeDetailPanel.dataset.placeId === p.id) {
          openPlaceDetail(p.id);
        }
        if (state.routeGenerated) {
          rebuildRoutePlan(true);
          customRouteRequestId += 1;
          customRouteStatus = 'loading';
          renderCustomRoute();
          updateTripBar();
          loadItineraryRoad(itineraryPath());
        }
        toast(`已移动「${p.name}」并保存`);
      });
      markerMap.set(p.id, marker);
      markers.push(marker);
    }
    clusterLayer.addLayers(markers);
    clusterLayer.addTo(map);
  }
