  function renderRoutes() {
    if (routeLayer) {
      map.removeLayer(routeLayer);
      routeLayer = null;
    }
    dom.routeLegend.querySelector('.legend-title').textContent = ui.showRoutes ? '建议路线' : '我的行程';
    dom.routeLegendRows.hidden = !ui.showRoutes;
    dom.routeLegend.hidden = !ui.showRoutes && !state.routeGenerated;
    if (!ui.showRoutes) {
      return;
    }
    routeLayer = L.layerGroup();
    for (const route of ROUTE_DATA) {
      const style = ROUTE_STYLES[route.group] || ROUTE_STYLES.drive;
      const displayCoords = route.coords.map(([lat, lng]) => toMapCoordinates(lat, lng));
      const casing = L.polyline(displayCoords, {
        color: '#fffdf8',
        weight: style.weight + 3,
        opacity: 0.72,
        interactive: false,
        lineCap: 'round',
        lineJoin: 'round'
      }).addTo(routeLayer);
      const line = L.polyline(displayCoords, {
        color: style.color,
        weight: style.weight,
        opacity: style.opacity,
        dashArray: style.dashArray,
        lineCap: style.lineCap || 'round',
        lineJoin: 'round',
        interactive: true
      });
      line.bindTooltip(`<strong>${esc(route.name)}</strong><br><span>${esc(route.detail)}</span>`, {
        sticky: true,
        opacity: 1,
        className: 'route-tooltip'
      });
      line.addTo(routeLayer);
    }
    routeLayer.addTo(map);
  }

  function toggleRoutes() {
    ui.showRoutes = !ui.showRoutes;
    if (ui.showRoutes) routesWereAutoHidden = false;
    dom.btnRoutes.classList.toggle('active', ui.showRoutes);
    dom.btnRoutes.setAttribute('aria-pressed', String(ui.showRoutes));
    renderRoutes();
  }

  // ── 自选行程：选择景点、自动排序、生成示意路线 ─────────
  function placeById(id) {
    return state.places.find((p) => p.id === id);
  }

  function haversineKm(a, b) {
    const R = 6371.0088;
    const toRad = (deg) => deg * Math.PI / 180;
    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);
    const lat1 = toRad(a.lat);
    const lat2 = toRad(b.lat);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  function roughRoadKm(a, b) {
    // Straight-line distance x 1.3: only for ordering and rough estimates, not navigation.
    return haversineKm(a, b) * 1.3;
  }

  function itineraryPath() {
    return plannedRoutePath || [];
  }

  function buildRoutePlan(selectedIds, startId, endId, respectOrder = false) {
    const planner = window.TravelMapRoutePlanner || window.TibetRoutePlanner;
    return planner.buildPlan({
      selectedIds,
      startId,
      endId,
      places: state.places,
      config: APP_CONFIG,
      respectOrder
    });
  }

  function rebuildRoutePlan(respectOrder = true) {
    const plan = journeyPlan(buildRoutePlan(state.itinerary, state.tripStart, state.tripEnd, respectOrder));
    plannedRoutePath = plan.path;
    plannedRouteGroups = plan.groups;
    plannedOvernights = plan.overnights || [];
    return plan;
  }
  function summarizePath() {
    return {
      km: timeline.km,
      hours: Math.round(timeline.minutes / 6) / 10,
      matchedLegs: timeline.legs.filter(leg => leg.source === 'road-network').length,
      totalLegs: timeline.legs.length
    };
  }

  function hideDefaultRoutesForCustom() {
    if (ui.showRoutes) {
      routesWereAutoHidden = true;
      ui.showRoutes = false;
      dom.btnRoutes.classList.remove('active');
      dom.btnRoutes.setAttribute('aria-pressed', 'false');
      renderRoutes();
    }
  }

  function restoreDefaultRoutesIfAutoHidden() {
    if (routesWereAutoHidden) {
      routesWereAutoHidden = false;
      ui.showRoutes = true;
      dom.btnRoutes.classList.add('active');
      dom.btnRoutes.setAttribute('aria-pressed', 'true');
      renderRoutes();
    }
  }

  function roadSegmentKey(a, b) {
    return `${a.lat.toFixed(6)},${a.lng.toFixed(6)}>${b.lat.toFixed(6)},${b.lng.toFixed(6)}`;
  }

  function fallbackRoadSegment(a, b) {
    const distanceKm = roughRoadKm(a, b);
    return {
      coords: [[a.lat, a.lng], [b.lat, b.lng]],
      distanceKm,
      durationMin: distanceKm / 50 * 60 + (distanceKm > 3 ? 6 : 0),
      source: 'fallback'
    };
  }

  async function fetchRoadSegment(a, b) {
    const key = roadSegmentKey(a, b);
    if (customRoadSegments.has(key)) return customRoadSegments.get(key);
    if (state.settings.offline || navigator.onLine === false || typeof fetch !== 'function') return null;
    const controller = new AbortController();
    pendingRoads.add(controller);
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const coords = `${a.lng},${a.lat};${b.lng},${b.lat}`;
      const url = `${ROAD_ROUTER_URL}/${coords}?overview=full&geometries=geojson&steps=false`;
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) throw new Error(`route service ${response.status}`);
      const payload = await response.json();
      const route = payload.routes?.[0];
      const geometry = route?.geometry?.coordinates;
      if (!Array.isArray(geometry) || geometry.length < 2) throw new Error('route geometry missing');
      const segment = {
        coords: geometry
          .filter((point) => Array.isArray(point) && point.length >= 2)
          .map(([lng, lat]) => [Number(lat), Number(lng)])
          .filter(([lat, lng]) => Number.isFinite(lat) && Number.isFinite(lng)),
        distanceKm: Number(route.distance) / 1000,
        durationMin: Number(route.duration) / 60,
        source: 'road-network'
      };
      if (segment.coords.length < 2 || !Number.isFinite(segment.durationMin) || !Number.isFinite(segment.distanceKm)) throw new Error('invalid route geometry');
      if (controller.signal.aborted) return null;
      segment.time = Date.now();
      customRoadSegments.set(key, segment);
      if (customRoadSegments.size > 120) customRoadSegments.delete(customRoadSegments.keys().next().value);
      return segment;
    } catch (err) {
      return null;
    } finally {
      clearTimeout(timer);
      pendingRoads.delete(controller);
    }
  }

  function customDisplaySegments() {
    return timeline.legs.filter(leg => !dayFocus || leg.day === dayFocus);
  }

  async function loadItineraryRoad(path, assign = false) {
    const requestId = ++customRouteRequestId;
    const initialCenter = map.getCenter(), initialZoom = map.getZoom();
    for (const task of pendingRoads) task.abort();
    if (!state.routeGenerated || path.length < 2) {
      customRouteStatus = 'fallback';
      renderCustomRoute();
      updateTripBar();
      return;
    }
    customRouteStatus = 'loading';
    renderCustomRoute();
    const legs = [...new Map(timeline.legs.filter(leg => leg.mode === 'car')
      .map(leg => [roadSegmentKey(leg.from, leg.to), leg])).values()];
    let cursor = 0;
    const worker = async () => {
      while (cursor < legs.length && requestId === customRouteRequestId) {
        const { from, to } = legs[cursor++];
        await fetchRoadSegment(from, to);
      }
    };
    await Promise.all([worker(), worker()]);
    if (requestId !== customRouteRequestId || !state.routeGenerated) return;
    const matched = legs.filter(({ from, to }) => customRoadSegments.has(roadSegmentKey(from, to))).length;
    customRouteStatus = !legs.length ? 'direct' : matched === legs.length ? 'ready' : (matched ? 'partial' : 'fallback');
    cacheRoads();
    const canFit = !dayFocus && dom.placeDetailPanel.hidden && map.getZoom() === initialZoom && map.getCenter().equals(initialCenter);
    if (assign && !dom.itineraryDialog.open) autoAssignItineraryDays();
    saveState(false);
    renderCustomRoute();
    updateTripBar();
    if (matched && canFit) fitPlaces(itineraryPath(), {maxZoom: 10});
    if (dom.itineraryDialog.open) {
      if (!dom.itineraryList.contains(document.activeElement)) renderItineraryDialog();
      else dom.itineraryList.addEventListener('focusout', () => {
        if (dom.itineraryDialog.open && !dom.itineraryList.contains(document.activeElement)) renderItineraryDialog();
      }, { once: true });
    }
    if (state.settings.offline || customRouteStatus === 'direct') return;
    if (customRouteStatus === 'ready') toast('已按公路路网绘制自选路线');
    else if (customRouteStatus === 'partial') toast('部分路段已匹配公路路网，其余保留示意线');
    else toast('在线路网暂不可用，已用直线示意路线');
  }

  function renderCustomRoute() {
    if (customRouteLayer) {
      map.removeLayer(customRouteLayer);
      customRouteLayer = null;
    }
    dom.routeLegend.querySelector('.legend-title').textContent = ui.showRoutes ? '建议路线' : '我的行程';
    dom.routeLegendRows.hidden = !ui.showRoutes;
    dom.routeLegend.hidden = !ui.showRoutes && !state.routeGenerated;
    dom.customLegend.hidden = true;
    dom.customLegend.classList.remove('is-road');
    if (dom.customLegendLabel) dom.customLegendLabel.textContent = '我的自选路线';
    if (!state.routeGenerated || !state.itinerary.length) return;
    const path = itineraryPath();
    if (path.length < 2) return;
    const displaySegments = customDisplaySegments(path).filter((segment) => segment.coords.length > 1);
    if (!displaySegments.length) return;
    const dayColors = ['#d64b3d', '#2777b5', '#d78a2d', '#29866b', '#7b57a6', '#ba4c7a', '#3b788f'];
    customRouteLayer = L.layerGroup();
    const routeLabel = travelLabel();
    dom.customLegendLabel.innerHTML = `${routeLabel}<div class="legend-days">${[...new Set(displaySegments.map(s => s.day))].map(d => `<b style="color:${dayColors[(d - 1) % 7]}">● D${d}</b>`).join('')}</div>`;
    dom.customLegend.classList.toggle('is-road', customRouteStatus === 'ready');
    for (const segment of displaySegments) {
      const coords = segment.coords.map(([lat, lng]) => toMapCoordinates(lat, lng));
      L.polyline(coords, {
        color: '#fffdf8',
        weight: 8,
        opacity: 0.78,
        interactive: false,
        lineCap: 'round',
        lineJoin: 'round'
      }).addTo(customRouteLayer);
      const line = L.polyline(coords, {
        color: dayColors[(segment.day - 1) % dayColors.length],
        weight: 4,
        opacity: 0.96,
        dashArray: segment.mode !== 'car' ? '2 8' : segment.source === 'road-network' ? null : '10 7',
        lineCap: 'round',
        lineJoin: 'round',
        className: `custom-route-line custom-route-day-${segment.day}`
      });
      line.bindTooltip(`<strong>第 ${segment.day} 天 · ${modeNames[segment.mode]} · ${formatDuration(segment.durationMin)}</strong><br><span>${esc(segment.from.name)} → ${esc(segment.to.name)}</span>`, {
        sticky: true,
        opacity: 1,
        className: 'route-tooltip'
      });
      line.addTo(customRouteLayer);
    }
    customRouteLayer.addTo(map);
    dom.customLegend.hidden = false;
  }
