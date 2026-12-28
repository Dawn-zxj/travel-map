  function stripHtml(value) {
    const tmp = document.createElement('div');
    tmp.innerHTML = String(value || '');
    return (tmp.textContent || tmp.innerText || '').replace(/\s+/g, ' ').trim();
  }

  function parseKml(text) {
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.querySelector('parsererror')) throw new Error('KML 文件解析失败');
    const items = [];
    for (const pm of doc.getElementsByTagName('Placemark')) {
      const point = pm.getElementsByTagName('Point')[0];
      const coordEl = point?.getElementsByTagName('coordinates')[0];
      if (!coordEl) continue;
      const bits = coordEl.textContent.trim().split(/[\s,]+/).map(Number);
      if (bits.length < 2 || !Number.isFinite(bits[0]) || !Number.isFinite(bits[1])) continue;
      const data = {};
      for (const d of pm.getElementsByTagName('Data')) {
        const key = d.getAttribute('name');
        const value = d.getElementsByTagName('value')[0]?.textContent || '';
        if (key) data[key] = value;
      }
      for (const sd of pm.getElementsByTagName('SimpleData')) {
        const key = sd.getAttribute('name');
        if (key && !(key in data)) data[key] = sd.textContent || '';
      }
      const nameEl = pm.getElementsByTagName('name')[0];
      const descEl = pm.getElementsByTagName('description')[0];
      items.push({
        id: data.id || '',
        name: nameEl?.textContent || data.name || '导入地点',
        lat: bits[1], lng: bits[0],
        area: data.area || FALLBACK_AREA,
        category: data.category || 'custom',
        priority: data.priority || '可加',
        stay: data.stay || '', route: data.route || '',
        description: data.description || stripHtml(descEl?.textContent || ''),
        winter: data.winter || '', source: data.source || data.url || '',
        coordinateSource: data.coordinateSource || '', geocodedQuery: data.geocodedQuery || '', geocodedAt: data.geocodedAt || '',
        overnightRecommended: data.overnightRecommended === 'true', overnightNote: data.overnightNote || '',
        mapVisible: data.mapVisible !== 'false', hidden: data.hidden === 'true'
      });
    }
    return items;
  }

  function parseGeoJson(text) {
    const obj = JSON.parse(text);
    const features = obj.type === 'FeatureCollection' ? obj.features : (obj.type === 'Feature' ? [obj] : []);
    const items = [];
    for (const f of features) {
      let lat; let lng;
      if (f.geometry?.type === 'Point') [lng, lat] = f.geometry.coordinates;
      if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) continue;
      const a = f.properties || {};
      const pick = (...keys) => keys.map((k) => a[k]).find((v) => v !== undefined && v !== null && v !== '');
      items.push({
        name: pick('name', 'Name', '名称', 'title') || '导入地点',
        lat: Number(lat), lng: Number(lng),
        area: pick('area', '地区') || FALLBACK_AREA,
        category: pick('category', '类型') || 'custom',
        priority: pick('priority', '优先级') || '可加',
        stay: String(pick('stay', '建议停留') || ''),
        route: String(pick('route', '位置', '路程') || ''),
        description: String(pick('description', 'desc', '看点', '备注') || ''),
        winter: String(pick('winter', '出行贴士', '冬季提示') || ''),
         source: String(pick('source', 'url', 'link') || ''),
         coordinateSource: String(pick('coordinateSource') || ''),
         geocodedQuery: String(pick('geocodedQuery') || ''),
         geocodedAt: String(pick('geocodedAt') || ''),
        overnightRecommended: pick('overnightRecommended') === true || pick('overnightRecommended') === 'true',
        overnightNote: String(pick('overnightNote') || ''),
        mapVisible: pick('mapVisible') !== false && pick('mapVisible') !== 'false',
        hidden: pick('hidden') === true || pick('hidden') === 'true'
      });
    }
    return items;
  }

  function parseGpx(text) {
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.querySelector('parsererror')) throw new Error('GPX 文件解析失败');
    const items = [];
    for (const wpt of doc.getElementsByTagName('wpt')) {
      const lat = Number(wpt.getAttribute('lat'));
      const lng = Number(wpt.getAttribute('lon'));
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      items.push({
        name: wpt.getElementsByTagName('name')[0]?.textContent || '导入地点',
        lat, lng,
        description: wpt.getElementsByTagName('desc')[0]?.textContent || '',
        category: 'custom', area: FALLBACK_AREA, priority: '可加'
      });
    }
    return items;
  }

  function parseImport(text, filename) {
    const lower = filename.toLowerCase();
    const trimmed = text.replace(/^\uFEFF/, '').trim();
    if (lower.endsWith('.kml')) return parseKml(trimmed);
    if (lower.endsWith('.gpx')) return parseGpx(trimmed);
    if (lower.endsWith('.geojson')) return parseGeoJson(trimmed);
    if (trimmed.startsWith('<kml') || trimmed.includes('<kml')) return parseKml(trimmed);
    if (trimmed.startsWith('<gpx') || trimmed.includes('<gpx')) return parseGpx(trimmed);
    const obj = JSON.parse(trimmed);
    if (Array.isArray(obj)) return obj;
    if (Array.isArray(obj.places)) return obj.places;
    if (obj.type === 'FeatureCollection' || obj.type === 'Feature') return parseGeoJson(trimmed);
    throw new Error('无法识别的文件格式');
  }

  function extractTripMetaFromImport(text, filename) {
    if (!filename.toLowerCase().endsWith('.json')) return null;
    try {
      const obj = JSON.parse(text.replace(/^\uFEFF/, '').trim());
      if (!obj || Array.isArray(obj) || !Array.isArray(obj.places)) return null;
      return {
        settings: obj.settings,
        itinerary: Array.isArray(obj.itinerary) ? obj.itinerary : [],
        itineraryPlan: Array.isArray(obj.itineraryPlan) ? obj.itineraryPlan : [],
        tripStart: typeof obj.tripStart === 'string' ? obj.tripStart : '',
        tripEnd: typeof obj.tripEnd === 'string' ? obj.tripEnd : '',
        routeGenerated: Boolean(obj.routeGenerated)
      };
    } catch {
      return null;
    }
  }

  async function handleImport() {
    dom.importError.hidden = true;
    dom.importError.textContent = '';
    const file = dom.importFile.files[0];
    if (!file) {
      dom.importError.textContent = '请先选择一个 JSON、GeoJSON、KML 或 GPX 文件。';
      dom.importError.hidden = false;
      return;
    }
    try {
      const text = await file.text();
      const rawItems = parseImport(text, file.name);
      if (!Array.isArray(rawItems) || !rawItems.length) throw new Error('没有找到可导入的地点');
      const replace = dom.importReplace.checked;
      const meta = extractTripMetaFromImport(text, file.name);
      const used = new Set(replace ? [] : state.places.map((p) => p.id));
      const normalized = rawItems.map((p) => normalizePlace(p, used)).filter(Boolean);
      if (!normalized.length) throw new Error('文件中没有有效的坐标点');
      if (replace) {
        state.places = normalized;
        if (meta) {
          const ids = new Set(state.places.map((p) => p.id));
          state.settings = settingsFrom({ ...meta.settings, offline: state.settings.offline || meta.settings?.offline });
          state.itineraryPlan = normalizeItineraryPlan(meta.itinerary, meta.itineraryPlan, state.places);
          state.tripStart = meta.tripStart && ids.has(meta.tripStart) ? meta.tripStart : '';
          state.tripEnd = meta.tripEnd && ids.has(meta.tripEnd) ? meta.tripEnd : '';
          state.routeGenerated = meta.routeGenerated && state.itinerary.length > 0;
        } else {
          state.itineraryPlan = [];
          state.tripStart = '';
          state.tripEnd = '';
          state.routeGenerated = false;
        }
      }
      else state.places.push(...normalized);
      customRouteRequestId += 1;
      customRouteStatus = state.routeGenerated ? 'loading' : 'idle';
      sanitizeTripRefs();
      if (state.routeGenerated && state.itinerary.length) hideDefaultRoutesForCustom();
      if (state.routeGenerated && state.itinerary.length) rebuildRoutePlan(true);
      saveState();
      dom.importFile.value = '';
      dom.importDialog.close();
      closeSheet();
      // Make imported points visible.
      ui.area = '全部';
      ui.categories = new Set(Object.keys(CATEGORY));
      ui.search = '';
      ui.topOnly = false;
      ui.selectedOnly = false;
      dom.searchInput.value = '';
      renderAll({ fit: false });
      if (state.routeGenerated && state.itinerary.length) {
        fitPlaces(itineraryPath(), { maxZoom: 10 });
        loadItineraryRoad(itineraryPath());
      }
      else fitPlaces(getVisiblePlaces());
      if (dom.itineraryDialog.open) renderItineraryDialog();
      toast(`已${replace ? '替换为' : '追加'} ${normalized.length} 个地点`);
    } catch (err) {
      dom.importError.textContent = `导入失败：${err.message}`;
      dom.importError.hidden = false;
    }
  }
