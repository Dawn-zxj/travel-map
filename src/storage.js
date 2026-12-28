  function newId(prefix = 'place') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function safeUrl(value) {
    if (!value) return '';
    try {
      const url = new URL(String(value).trim());
      return (url.protocol === 'http:' || url.protocol === 'https:') ? url.href : '';
    } catch {
      return '';
    }
  }

  function imagesFor(place) {
    const list = IMAGE_DATA[place.id];
    const images = Array.isArray(list) ? list : [];
    return place.photo ? [{ src: place.photo, caption: place.name, credit: '我的照片' }, ...images] : images;
  }

  function cloneInitial() {
    const usedIds = new Set();
    return INITIAL_PLACES.map((place) => normalizePlace(place, usedIds)).filter(Boolean);
  }

  function normalizePlace(raw, usedIds) {
    if (!raw || typeof raw !== 'object') return null;
    const latValue = raw.lat ?? raw.latitude;
    const lngValue = raw.lng ?? raw.longitude ?? raw.lon;
    const lat = Number(latValue);
    const lng = Number(lngValue);
    if (!String(latValue ?? '').trim() || !String(lngValue ?? '').trim() || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
    let id = String(raw.id || '').trim();
    if (!id || usedIds.has(id)) id = newId();
    usedIds.add(id);
    const area = AREAS.includes(raw.area) ? raw.area : FALLBACK_AREA;
    const category = Object.hasOwn(CATEGORY, raw.category) ? raw.category : 'custom';
    const priority = PRIORITIES.includes(raw.priority) ? raw.priority : '可加';
    const name = String(raw.name || raw.title || '未命名地点').trim().slice(0, 80) || '未命名地点';
    return {
      id,
      name,
      area,
      category,
      priority,
      lat: round6(lat),
      lng: round6(lng),
      ...Object.fromEntries(['stayMin', 'stayMax', 'recommendedStay']
        .filter(key => Number(raw[key]) > 0).map(key => [key, Number(raw[key])])),
      stay: String(raw.stay || '').trim().slice(0, 60),
      route: String(raw.route || '').trim().slice(0, 240),
      description: String(raw.description ?? raw.desc ?? '').trim().slice(0, 800),
      winter: String(raw.winter || '').trim().slice(0, 500),
      source: safeUrl(raw.source || ''),
      coordinateSource: String(raw.coordinateSource || '').trim().slice(0, 120),
      geocodedQuery: String(raw.geocodedQuery || '').trim().slice(0, 240),
      geocodedAt: String(raw.geocodedAt || '').trim().slice(0, 40),
      photo: validPhoto(raw.photo) ? raw.photo : '',
      hours: String(raw.hours || '').slice(0, 180),
      hoursUrl: safeUrl(raw.hoursUrl),
      mapVisible: raw.mapVisible !== false,
      overnightRecommended: raw.overnightRecommended === true,
      overnightNote: String(raw.overnightNote || '').trim().slice(0, 240),
      hidden: raw.hidden === true
    };
  }

  function loadInitialState() {
    try {
      let raw;
      try { raw = localStorage.getItem(STORAGE_KEY); } catch { /* Shared files also work without storage. */ }
      raw ||= snapshot && JSON.stringify(snapshot.state);
      if (raw) {
        const parsed = JSON.parse(raw);
        const incoming = Array.isArray(parsed) ? parsed : parsed.places;
        if (Array.isArray(incoming) && incoming.length) {
          const used = new Set();
          let places = incoming.map((p) => normalizePlace(p, used)).filter(Boolean);
          if (places.length) {
            let migrated = false;
            // v1 -> v2: keep the user's edits while adding newly supplied Shigatse places.
            if ((Number(parsed.dataVersion) || 1) < DATA_VERSION) {
              const existingIds = new Set(places.map((p) => p.id));
              for (const initial of INITIAL_PLACES) {
                if (!existingIds.has(initial.id)) {
                  const added = normalizePlace(initial, used);
                  if (added) places.push(added);
                }
              }
              const initialById = new Map(INITIAL_PLACES.map((place) => [place.id, place]));
              for (const place of places) {
                const initial = initialById.get(place.id);
                if (!initial) continue;
                if (initial.mapVisible === false) place.mapVisible = false;
                if (initial.overnightRecommended === true) {
                  place.overnightRecommended = true;
                  place.overnightNote = initial.overnightNote || place.overnightNote;
                }
              }
              migrated = true;
            }
            const ids = new Set(places.map((p) => p.id));
            const itineraryPlan = normalizeItineraryPlan(parsed.itinerary, parsed.itineraryPlan, places);
            const itinerary = itineraryPlan.map((entry) => entry.placeId);
            const hasSavedTrip = itinerary.length > 0 || Array.isArray(parsed.itinerary);
            const usableEndpoint = (id) => ids.has(id) && !places.find((place) => place.id === id)?.hidden;
            const pickEndpoint = (value, fallback) => {
              if (value === '') return '';
              if (typeof value === 'string' && usableEndpoint(value)) return value;
              return usableEndpoint(fallback) ? fallback : '';
            };
            const tripStart = hasSavedTrip ? pickEndpoint(parsed.tripStart, DEFAULT_START) : pickEndpoint(DEFAULT_START, '');
            const tripEnd = hasSavedTrip ? pickEndpoint(parsed.tripEnd, DEFAULT_END) : pickEndpoint(DEFAULT_END, '');
            const routeGenerated = Boolean(parsed.routeGenerated) && itinerary.length > 0;
            return { places, restored: true, migrated, itinerary, itineraryPlan, tripStart, tripEnd, routeGenerated, settings: parsed.settings };
          }
        }
      }
    } catch (err) {
      console.warn('读取本地存储失败', err);
    }
    return {
      places: cloneInitial(),
      restored: false,
      migrated: false,
      itinerary: [],
      itineraryPlan: [],
      tripStart: defaultEndpoint(DEFAULT_START),
      tripEnd: defaultEndpoint(DEFAULT_END),
      routeGenerated: false
    };
  }

  function saveState(record = true) {
    if (map && $('offline').checked !== !!state.settings.offline) syncPrivacy();
    updatePlanTimes();
    if (record) history.push(state);
    updateHistoryButtons();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        version: 3,
        settings: state.settings,
        dataVersion: DATA_VERSION,
        updatedAt: new Date().toISOString(),
        places: state.places,
        itinerary: state.itinerary,
        itineraryPlan: state.itineraryPlan,
        tripStart: state.tripStart,
        tripEnd: state.tripEnd,
        routeGenerated: state.routeGenerated
      }));
      const t = new Date().toLocaleTimeString('zh-CN', { hour12: false, hour: '2-digit', minute: '2-digit' });
      dom.saveStatus.textContent = `${state.settings.offline ? '仅本地 · ' : ''}已自动保存到本机 · ${t}`;
      dom.saveStatus.className = 'save-status ok';
    } catch (err) {
      console.warn('写入本地存储失败', err);
      dom.saveStatus.textContent = '本机保存失败，请立即导出 JSON';
      dom.saveStatus.className = 'save-status warn';
      toast('本地空间不足或不可写，请立即导出 JSON 备份', 'error');
    }
  }
