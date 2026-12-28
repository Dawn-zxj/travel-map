(() => {
  'use strict';

  function haversineKm(a, b) {
    const earthRadiusKm = 6371.0088;
    const toRadians = (degrees) => degrees * Math.PI / 180;
    const latitudeDifference = toRadians(b.lat - a.lat);
    const longitudeDifference = toRadians(b.lng - a.lng);
    const latitudeA = toRadians(a.lat);
    const latitudeB = toRadians(b.lat);
    const haversine = Math.sin(latitudeDifference / 2) ** 2
      + Math.cos(latitudeA) * Math.cos(latitudeB) * Math.sin(longitudeDifference / 2) ** 2;
    return 2 * earthRadiusKm * Math.asin(Math.min(1, Math.sqrt(haversine)));
  }

  function roughRoadKm(a, b) {
    return haversineKm(a, b) * 1.3;
  }

  function normalizePlannerConfig(config = {}) {
    const planner = config.planner && typeof config.planner === 'object' ? config.planner : {};
    return {
      areaOrder: Array.isArray(planner.areaOrder) ? planner.areaOrder.filter(Boolean) : [],
      startAreaOrders: planner.startAreaOrders && typeof planner.startAreaOrders === 'object'
        ? planner.startAreaOrders : {},
      clusterRules: planner.clusterRules && typeof planner.clusterRules === 'object'
        ? planner.clusterRules : {},
      areaProfiles: planner.areaProfiles && typeof planner.areaProfiles === 'object'
        ? planner.areaProfiles : {},
      defaultClusterRadiusKm: Number.isFinite(Number(planner.defaultClusterRadiusKm))
        ? Number(planner.defaultClusterRadiusKm) : 12
    };
  }

  function orderLocalClusterIds(points, anchor, originalIndex) {
    const remaining = [...points];
    const ordered = [];
    let current = anchor || remaining[0];
    while (remaining.length) {
      let bestIndex = 0;
      let bestScore = Infinity;
      for (let index = 0; index < remaining.length; index += 1) {
        const point = remaining[index];
        const distance = current ? roughRoadKm(current, point) : 0;
        const tieBreak = (originalIndex.get(point.id) ?? 0) / 100000;
        if (distance + tieBreak < bestScore) {
          bestScore = distance + tieBreak;
          bestIndex = index;
        }
      }
      current = remaining.splice(bestIndex, 1)[0];
      ordered.push(current.id);
    }
    return ordered;
  }

  function buildAreaClusters(selectedIds, area, originalIndex, startId, endId, placeById, planner) {
    const points = selectedIds
      .map(placeById)
      .filter((place) => place && place.area === area && place.id !== startId && place.id !== endId);
    if (!points.length) return [];

    const remaining = new Map(points.map((place) => [place.id, place]));
    const clusters = [];
    const rule = planner.clusterRules[area];
    const ruleRadius = Number.isFinite(Number(rule?.radiusKm))
      ? Number(rule.radiusKm) : planner.defaultClusterRadiusKm;
    const ruleAnchor = rule?.anchorId ? placeById(rule.anchorId) : null;
    if (ruleAnchor) {
      const local = points.filter((place) => haversineKm(place, ruleAnchor) <= ruleRadius);
      if (local.length) {
        for (const place of local) remaining.delete(place.id);
        const anchor = local.some((place) => place.id === ruleAnchor.id)
          ? ruleAnchor
          : local.slice().sort((a, b) => roughRoadKm(a, ruleAnchor) - roughRoadKm(b, ruleAnchor))[0];
        clusters.push({
          area,
          ids: orderLocalClusterIds(local, anchor, originalIndex),
          anchor,
          label: rule.label || `${area}近区`,
          grouped: local.length > 1
        });
      }
    }

    const connectRadius = Number.isFinite(Number(rule?.connectRadiusKm))
      ? Number(rule.connectRadiusKm) : planner.defaultClusterRadiusKm;
    while (remaining.size) {
      const seed = [...remaining.values()]
        .sort((a, b) => (originalIndex.get(a.id) ?? 0) - (originalIndex.get(b.id) ?? 0))[0];
      const members = [seed];
      remaining.delete(seed.id);
      let expanded = true;
      while (expanded) {
        expanded = false;
        for (const candidate of [...remaining.values()]) {
          if (members.some((member) => haversineKm(member, candidate) <= connectRadius)) {
            members.push(candidate);
            remaining.delete(candidate.id);
            expanded = true;
          }
        }
      }
      const anchor = members.slice().sort((a, b) => {
        const aCost = members.reduce((sum, place) => sum + roughRoadKm(a, place), 0);
        const bCost = members.reduce((sum, place) => sum + roughRoadKm(b, place), 0);
        return aCost - bCost || (originalIndex.get(a.id) ?? 0) - (originalIndex.get(b.id) ?? 0);
      })[0];
      clusters.push({
        area,
        ids: orderLocalClusterIds(members, anchor, originalIndex),
        anchor,
        label: members.length > 1 ? `${area}近区` : anchor.name,
        grouped: members.length > 1
      });
    }
    return clusters;
  }

  function clusterPathCost(clusters, entry, exit) {
    const points = [entry, ...clusters.map((cluster) => cluster.anchor), exit].filter(Boolean);
    let cost = 0;
    for (let index = 1; index < points.length; index += 1) {
      cost += roughRoadKm(points[index - 1], points[index]);
    }
    return cost;
  }

  function orderClustersByTravel(clusters, entry, exit, originalIndex, respectOrder) {
    if (clusters.length < 2) return clusters.slice();
    if (respectOrder) {
      return clusters.slice().sort((a, b) => {
        const aIndex = Math.min(...a.ids.map((id) => originalIndex.get(id) ?? 0));
        const bIndex = Math.min(...b.ids.map((id) => originalIndex.get(id) ?? 0));
        return aIndex - bIndex;
      });
    }

    const remaining = clusters.slice();
    const ordered = [];
    let current = entry || remaining[0].anchor;
    while (remaining.length) {
      let bestIndex = 0;
      let bestScore = Infinity;
      for (let index = 0; index < remaining.length; index += 1) {
        const candidate = remaining[index];
        const exitAdjustment = exit ? roughRoadKm(candidate.anchor, exit) * 0.08 : 0;
        const tieBreak = Math.min(...candidate.ids.map((id) => originalIndex.get(id) ?? 0)) / 100000;
        const score = roughRoadKm(current, candidate.anchor) - exitAdjustment + tieBreak;
        if (score < bestScore) {
          bestScore = score;
          bestIndex = index;
        }
      }
      const next = remaining.splice(bestIndex, 1)[0];
      ordered.push(next);
      current = next.anchor;
    }

    let best = ordered;
    let bestCost = clusterPathCost(best, entry, exit);
    let improved = true;
    while (improved) {
      improved = false;
      for (let first = 0; first < best.length - 1; first += 1) {
        for (let last = first + 1; last < best.length; last += 1) {
          const candidate = best.slice();
          candidate.splice(first, last - first + 1, ...best.slice(first, last + 1).reverse());
          const cost = clusterPathCost(candidate, entry, exit);
          if (cost + 0.01 < bestCost) {
            best = candidate;
            bestCost = cost;
            improved = true;
          }
        }
      }
    }
    return best;
  }

  function orderedRouteAreas(selectedIds, start, respectOrder, placeById, planner) {
    const selectedAreas = [];
    for (const id of selectedIds) {
      const area = placeById(id)?.area;
      if (area && !selectedAreas.includes(area)) selectedAreas.push(area);
    }
    if (respectOrder) return selectedAreas;
    const configured = planner.startAreaOrders[start?.area] || planner.areaOrder;
    const ordered = Array.isArray(configured) ? configured : [];
    return [...ordered.filter((area) => selectedAreas.includes(area)), ...selectedAreas.filter((area) => !ordered.includes(area))];
  }

  function addRouteWaypoint(path, place) {
    if (place && (!path.length || path[path.length - 1].id !== place.id)) path.push(place);
  }

  function waypointPlaces(ids, placeById) {
    return (Array.isArray(ids) ? ids : []).map(placeById).filter(Boolean);
  }

  function overnightRecommendations(orderedIds, placeById) {
    return orderedIds
      .map(placeById)
      .filter((place) => place?.overnightRecommended === true)
      .map((place) => ({
        placeId: place.id,
        place,
        note: place.overnightNote || '建议结合游玩安排，在景点周边住宿一晚。'
      }));
  }

  function buildPlan({ selectedIds, startId, endId, places, config = {}, respectOrder = false }) {
    const planner = normalizePlannerConfig(config);
    const placesById = new Map(places.map((place) => [place.id, place]));
    const placeById = (id) => placesById.get(id);
    const originalIndex = new Map(selectedIds.map((id, index) => [id, index]));
    const start = startId ? placeById(startId) : null;
    const end = endId ? placeById(endId) : null;
    const selected = [...new Set(selectedIds)].filter((id) => {
      const place = placeById(id);
      return place && !place.hidden;
    });
    const path = [];
    const orderedIds = [];
    const groups = [];
    addRouteWaypoint(path, start);
    if (respectOrder) {
      // Preserve interleaved regions and individual visits, including endpoints.
      const visits = [];
      const addTransfers = ids => {
        for (const p of waypointPlaces(ids, placeById)) {
          if (!p.hidden) addRouteWaypoint(path, p);
        }
      };
      for (const [i, id] of selected.entries()) {
        const p = placeById(id);
        const area = p.area;
        const profile = planner.areaProfiles[area] || {};
        if (placeById(selected[i - 1])?.area !== area && p.id !== startId) {
          addTransfers(start?.area === area && i === 0
            ? profile.beforeWaypointsIfStartArea || profile.beforeWaypoints
            : profile.beforeWaypointsIfStartAreaDifferent || profile.beforeWaypoints);
          addTransfers(profile.routeWaypoints);
        }
        addRouteWaypoint(path, p);
        visits.push(path.length - 1);
        if (placeById(selected[i + 1])?.area !== area && p.id !== endId &&
            !(profile.skipAfterWhenEndId && profile.skipAfterWhenEndId === endId) &&
            !profile.skipAfterWhenEndAreaIn?.includes(end?.area)) {
          addTransfers(profile.afterWaypoints);
        }
      }
      addRouteWaypoint(path, end);
      return { orderedIds: selected, path, visits, groups, overnights: overnightRecommendations(selected, placeById) };
    }

    for (const area of orderedRouteAreas(selected, start, respectOrder, placeById, planner)) {
      const clusters = buildAreaClusters(selected, area, originalIndex, startId, endId, placeById, planner);
      if (!clusters.length) continue;
      const profile = planner.areaProfiles[area] && typeof planner.areaProfiles[area] === 'object'
        ? planner.areaProfiles[area] : {};
      const isStartArea = start?.area === area;
      const entryOverride = profile.startAreaEntryAnchorIds?.[area];
      const entry = placeById(isStartArea && entryOverride ? entryOverride : profile.entryAnchorId)
        || path[path.length - 1] || start;
      const configuredAfter = Array.isArray(profile.afterWaypoints) ? profile.afterWaypoints : [];
      const exit = placeById(profile.exitAnchorId)
        || placeById(configuredAfter[configuredAfter.length - 1])
        || end;
      const orderedClusters = orderClustersByTravel(clusters, entry, exit, originalIndex, respectOrder);
      if (respectOrder) {
        for (const cluster of orderedClusters) {
          cluster.ids.sort((a, b) => (originalIndex.get(a) ?? 0) - (originalIndex.get(b) ?? 0));
        }
      }
      orderedIds.push(...orderedClusters.flatMap((cluster) => cluster.ids));
      groups.push(...orderedClusters);

      const before = isStartArea
        ? (profile.beforeWaypointsIfStartArea || profile.beforeWaypoints || [])
        : (profile.beforeWaypointsIfStartAreaDifferent || profile.beforeWaypoints || []);
      for (const place of waypointPlaces(before, placeById)) addRouteWaypoint(path, place);
      for (const place of waypointPlaces(profile.routeWaypoints, placeById)) addRouteWaypoint(path, place);
      for (const cluster of orderedClusters) addRouteWaypoint(path, cluster.anchor);
      const skipAfterWhenEndAreaIn = Array.isArray(profile.skipAfterWhenEndAreaIn) ? profile.skipAfterWhenEndAreaIn : [];
      const skipAfter = (profile.skipAfterWhenEndId && profile.skipAfterWhenEndId === endId)
        || (end && skipAfterWhenEndAreaIn.includes(end.area));
      if (!skipAfter) {
        for (const place of waypointPlaces(profile.afterWaypoints, placeById)) addRouteWaypoint(path, place);
      }
    }
    addRouteWaypoint(path, end);
    if (selected.includes(startId)) orderedIds.unshift(startId);
    if (endId !== startId && selected.includes(endId)) orderedIds.push(endId);
    const overnights = overnightRecommendations(orderedIds, placeById);
    return { orderedIds, path, groups, overnights };
  }

  const plannerApi = { buildPlan };
  window.TravelMapRoutePlanner = plannerApi;
  window.TibetRoutePlanner = plannerApi;
})();
