(() => {
  'use strict';

  const APP_CONFIG = window.__APP_CONFIG__ && typeof window.__APP_CONFIG__ === 'object'
    ? window.__APP_CONFIG__ : {};
  const INITIAL_PLACES = window.__TRIP_DATA__ || [];
  const ROUTE_DATA = window.__ROUTE_DATA__ || [];
  const IMAGE_DATA = window.__IMAGE_DATA__ || {};
  const STORAGE_KEY = String(APP_CONFIG.storageKey || `${APP_CONFIG.id || 'trip-map'}-v1`);
  const DATA_VERSION = 2;
  const ROAD_ROUTER_URL = 'https://router.project-osrm.org/route/v1/driving';
  const TRIP = {
    title: '旅行地图',
    eyebrow: '',
    dates: '',
    dateLabel: '',
    route: '',
    note: '地图点位与路程为行程规划参考，不是实时导航。',
    ...APP_CONFIG
  };
  const MAP_CONFIG = APP_CONFIG.map && typeof APP_CONFIG.map === 'object' ? APP_CONFIG.map : {};
  const MAP_PROVIDER = String(MAP_CONFIG.provider || '').toLowerCase();
  const MAP_COORDINATE_SYSTEM = String(MAP_CONFIG.coordinateSystem || (MAP_PROVIDER === 'amap' ? 'gcj02' : 'wgs84')).toLowerCase();

  const CATEGORY = {
    must: { label: '经典必看', glyph: '★', color: '#d55a3f' },
    photo: { label: '小众机位', glyph: '◎', color: '#118c96' },
    seasonal: { label: '季节限定', glyph: '✦', color: '#b5852d' },
    remote: { label: '远线备选', glyph: '▲', color: '#71808f' },
    hub: { label: '交通节点', glyph: '◆', color: '#8b6946' },
    custom: { label: '我的地点', glyph: '＋', color: '#b34a70' }
  };
  const configuredAreas = Array.isArray(APP_CONFIG.areaOrder) ? APP_CONFIG.areaOrder.filter(Boolean) : [];
  const dataAreas = INITIAL_PLACES.map((place) => place.area).filter(Boolean);
  const AREAS = [...new Set([...configuredAreas, ...dataAreas])];
  const FALLBACK_AREA = AREAS.includes(APP_CONFIG.defaultArea) ? APP_CONFIG.defaultArea : (AREAS[0] || '其他');
  const DEFAULT_START = typeof APP_CONFIG.defaultStart === 'string' ? APP_CONFIG.defaultStart : '';
  const DEFAULT_END = typeof APP_CONFIG.defaultEnd === 'string' ? APP_CONFIG.defaultEnd : '';
  const PRIORITIES = ['首选', '可加', '慎选', '参考'];
  const PRIORITY_RANK = { 首选: 0, 可加: 1, 慎选: 2, 参考: 3 };
  const ROUTE_STYLES = {
    artery: { color: '#68879a', weight: 4, opacity: 0.72, dashArray: null },
    altay: { color: '#d08a2c', weight: 4.5, opacity: 0.94, dashArray: null },
    ili: { color: '#168d8b', weight: 4.5, opacity: 0.94, dashArray: null },
    duku: { color: '#d8523e', weight: 4.5, opacity: 0.95, dashArray: null },
    remote: { color: '#8c84a0', weight: 3.3, opacity: 0.78, dashArray: '2 9', lineCap: 'round' },
    drive: { color: '#0b7285', weight: 4, opacity: 0.82, dashArray: null },
    train: { color: '#6d45c7', weight: 4, opacity: 0.95, dashArray: '2 10', lineCap: 'round' },
    namtso: { color: '#d97706', weight: 4, opacity: 0.9, dashArray: null },
    shigatse: { color: '#b1486b', weight: 4, opacity: 0.86, dashArray: null }
  };

  const ui = {
    area: '全部',
    categories: new Set(Object.keys(CATEGORY)),
    search: '',
    topOnly: false,
    selectedOnly: false,
    showHidden: false,
    editMode: false,
    addMode: false,
    showRoutes: true,
    base: 'art',
    sidebarCollapsed: false
  };
  let state = {
    places: [],
    itinerary: [],
    itineraryPlan: [],
    tripStart: DEFAULT_START,
    tripEnd: DEFAULT_END,
    routeGenerated: false
  };
  let map;
  let clusterLayer;
  let routeLayer;
  let activeBaseLayer;
  let customRouteLayer;
  let routesWereAutoHidden = false;
  let customRouteRequestId = 0;
  let customRouteStatus = 'idle';
  let customRoadSegments = new Map();
  let plannedRoutePath = null;
  let plannedRouteGroups = [];
  let plannedOvernights = [];
  let geocoderResults = [];
  let geocoderLayer = null;
  let onlineTileErrorNotified = false;
  const markerMap = new Map();
  let toastTimer;
  const dom = {};
  const mobileQuery = window.matchMedia('(max-width: 880px)');
  const isMobile = () => mobileQuery.matches;

  const $ = (id) => document.getElementById(id);

  function areaLabel(area) {
    return APP_CONFIG.areaLabels?.[area] || area;
  }

  function defaultEndpoint(value, places = INITIAL_PLACES) {
    if (!value) return '';
    const place = places.find((item) => item.id === value);
    return place && !place.hidden ? value : '';
  }

  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[ch]));
  }

  function round6(value) {
    return Math.round(Number(value) * 1e6) / 1e6;
  }

  function parseStayMinutes(value) {
    const text = String(value || '').trim();
    if (!text) return 90;
    if (/半天/.test(text)) return 180;
    if (/全天|1天/.test(text)) return 360;
    const hours = [...text.matchAll(/(\d+(?:\.\d+)?)\s*(?:–|-|至)?\s*(\d+(?:\.\d+)?)?\s*小时/g)]
      .map((match) => (Number(match[2] || match[1]) + Number(match[1])) / 2);
    if (hours.length) return Math.max(15, Math.round(hours.reduce((sum, value) => sum + value, 0) * 60));
    return 90;
  }

  function itineraryPlanEntry(raw, index, placesById) {
    const placeId = typeof raw === 'string' ? raw : String(raw?.placeId || raw?.id || '');
    if (!placeId || !placesById.has(placeId)) return null;
    const place = placesById.get(placeId);
    const day = Number(raw?.day);
    const order = Number(raw?.order);
    const stayMin = Number(raw?.stayMin);
    return {
      placeId,
      day: Number.isFinite(day) && day >= 1 ? Math.round(day) : 1,
      order: Number.isFinite(order) && order >= 0 ? Math.round(order) : index,
      startTime: /^\d{2}:\d{2}$/.test(String(raw?.startTime || '')) ? raw.startTime : '09:00',
      stayMin: Number.isFinite(stayMin) && stayMin > 0 ? Math.round(stayMin) : parseStayMinutes(place.stay),
      transportFromPrevious: String(raw?.transportFromPrevious || 'car'),
      note: String(raw?.note || '').trim().slice(0, 240),
      locked: raw?.locked === true
    };
  }

  function normalizeItineraryPlan(rawItinerary, rawPlan, places) {
    const placesById = new Map(places.map((place) => [place.id, place]));
    const source = Array.isArray(rawPlan) && rawPlan.length ? rawPlan : (Array.isArray(rawItinerary) ? rawItinerary : []);
    const result = [];
    const seen = new Set();
    for (const raw of source) {
      const entry = itineraryPlanEntry(raw, result.length, placesById);
      if (!entry || seen.has(entry.placeId) || placesById.get(entry.placeId)?.hidden) continue;
      seen.add(entry.placeId);
      result.push(entry);
    }
    return result.sort((a, b) => a.day - b.day || a.order - b.order)
      .map((entry, index, entries) => ({ ...entry, order: entries.filter((item) => item.day === entry.day).indexOf(entry) }));
  }

  function itineraryIds() {
    return state.itinerary.slice();
  }

  function syncItineraryPlanOrder() {
    const planById = new Map(state.itineraryPlan.map((entry) => [entry.placeId, entry]));
    const placesById = new Map(state.places.map((place) => [place.id, place]));
    state.itineraryPlan = state.itinerary.map((placeId, index) => (
      planById.get(placeId) || itineraryPlanEntry(placeId, index, placesById)
    )).filter(Boolean);
    const orderByDay = new Map();
    state.itineraryPlan = state.itineraryPlan.map((entry) => {
      const order = orderByDay.get(entry.day) || 0;
      orderByDay.set(entry.day, order + 1);
      return { ...entry, order };
    });
  }

  function planEntryFor(placeId) {
    return state.itineraryPlan.find((entry) => entry.placeId === placeId);
  }

  function plannerConfig() {
    return APP_CONFIG.planner && typeof APP_CONFIG.planner === 'object' ? APP_CONFIG.planner : {};
  }

  function timeToMinutes(value, fallback = 9 * 60) {
    const match = String(value || '').match(/^(\d{1,2}):(\d{2})$/);
    if (!match) return fallback;
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    return hours >= 0 && hours <= 23 && minutes >= 0 && minutes <= 59 ? hours * 60 + minutes : fallback;
  }

  function minutesToTime(value) {
    const minutes = Math.max(0, Math.round(Number(value) || 0));
    const hours = Math.floor(minutes / 60) % 24;
    return `${String(hours).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  }

  function formatDuration(minutes) {
    const value = Math.max(0, Math.round(Number(minutes) || 0));
    if (value < 60) return `${value} 分钟`;
    const hours = Math.floor(value / 60);
    const rest = value % 60;
    return rest ? `${hours} 小时 ${rest} 分钟` : `${hours} 小时`;
  }

  function parseTripDays() {
    const configured = Number(plannerConfig().tripDays ?? plannerConfig().days);
    if (Number.isFinite(configured) && configured > 0) return Math.max(1, Math.round(configured));
    const dateText = String(TRIP.dates || '');
    const fullRange = dateText.match(/(\d{4})[./](\d{1,2})[./](\d{1,2})\s*[–—-]\s*(?:(\d{4})[./])?(\d{1,2})[./](\d{1,2})/);
    if (fullRange) {
      const start = Date.UTC(Number(fullRange[1]), Number(fullRange[2]) - 1, Number(fullRange[3]));
      const end = Date.UTC(Number(fullRange[4] || fullRange[1]), Number(fullRange[5]) - 1, Number(fullRange[6]));
      if (end >= start) return Math.round((end - start) / 86400000) + 1;
    }
    return 1;
  }

  function plannerDayStart() {
    return minutesToTime(timeToMinutes(plannerConfig().dayStartTime || '09:00'));
  }

  function plannerAvailableMinutes() {
    const configured = Number(plannerConfig().dailyAvailableMin ?? plannerConfig().availableMinutes);
    return Number.isFinite(configured) && configured > 0 ? Math.round(configured) : 600;
  }

  function plannerDefaultStay(place) {
    const configured = Number(plannerConfig().defaultStayMin);
    if (Number.isFinite(configured) && configured > 0) return Math.round(configured);
    return parseStayMinutes(place?.stay);
  }

  function routeEstimateBetween(from, to) {
    if (!from || !to) return { distanceKm: 0, durationMin: 0, source: 'none' };
    const segment = customRoadSegments.get(roadSegmentKey(from, to));
    return segment || fallbackRoadSegment(from, to);
  }

  function planEntriesByDay() {
    const map = new Map();
    for (const entry of state.itineraryPlan) {
      if (!map.has(entry.day)) map.set(entry.day, []);
      map.get(entry.day).push(entry);
    }
    for (const entries of map.values()) entries.sort((a, b) => a.order - b.order);
    return map;
  }

  function updatePlanTimes() {
    const byDay = planEntriesByDay();
    for (const [day, entries] of byDay) {
      let cursor = timeToMinutes(plannerDayStart());
      for (const entry of entries) {
        const previous = state.itinerary[state.itinerary.indexOf(entry.placeId) - 1];
        const previousPlace = previous ? placeById(previous) : (day === 1 ? placeById(state.tripStart) : null);
        const travel = routeEstimateBetween(previousPlace, placeById(entry.placeId));
        cursor += travel.durationMin;
        entry.startTime = minutesToTime(cursor);
        entry.stayMin = Math.max(15, Math.round(Number(entry.stayMin) || plannerDefaultStay(placeById(entry.placeId))));
        cursor += entry.stayMin;
      }
    }
  }

  function autoAssignItineraryDays() {
    const ids = state.itinerary.slice();
    if (!ids.length) {
      state.itineraryPlan = [];
      return;
    }
    const available = plannerAvailableMinutes();
    const days = parseTripDays();
    const placesById = new Map(state.places.map((place) => [place.id, place]));
    const entries = [];
    let day = 1;
    let dayMinutes = 0;
    let previous = placeById(state.tripStart);
    for (const [index, id] of ids.entries()) {
      const place = placesById.get(id);
      if (!place) continue;
      const travel = routeEstimateBetween(previous, place);
      const stayMin = plannerDefaultStay(place);
      const required = travel.durationMin + stayMin;
      if (dayMinutes > 0 && day < days && dayMinutes + required > available) {
        day += 1;
        dayMinutes = 0;
        previous = placeById(ids[index - 1]) || previous;
      }
      const dayEntries = entries.filter((entry) => entry.day === day);
      entries.push({
        placeId: id,
        day,
        order: dayEntries.length,
        startTime: minutesToTime(timeToMinutes(plannerDayStart()) + dayMinutes + travel.durationMin),
        stayMin,
        transportFromPrevious: 'car',
        note: '',
        locked: false
      });
      dayMinutes += required;
      previous = place;
    }
    state.itineraryPlan = entries;
    updatePlanTimes();
  }

  function dayMetrics(day, entries) {
    const available = plannerAvailableMinutes();
    let travelMin = 0;
    let distanceKm = 0;
    let previous = placeById(state.tripStart);
    const firstIndex = state.itinerary.indexOf(entries[0]?.placeId);
    if (firstIndex > 0) previous = placeById(state.itinerary[firstIndex - 1]);
    for (const entry of entries) {
      const place = placeById(entry.placeId);
      const segment = routeEstimateBetween(previous, place);
      distanceKm += segment.distanceKm;
      travelMin += segment.durationMin;
      previous = place;
    }
    const lastDay = Math.max(day, ...state.itineraryPlan.map((entry) => entry.day));
    if (day === lastDay && state.tripEnd && previous && placeById(state.tripEnd)?.id !== previous.id) {
      const segment = routeEstimateBetween(previous, placeById(state.tripEnd));
      distanceKm += segment.distanceKm;
      travelMin += segment.durationMin;
    }
    const stayMin = entries.reduce((sum, entry) => sum + Math.max(15, Number(entry.stayMin) || 0), 0);
    const totalMin = Math.round(travelMin + stayMin);
    const startMin = Math.min(...entries.map((entry) => timeToMinutes(entry.startTime, timeToMinutes(plannerDayStart()))));
    const endMin = startMin + totalMin;
    return {
      day,
      distanceKm: Math.round(distanceKm),
      travelMin: Math.round(travelMin),
      stayMin,
      totalMin,
      availableMin: available,
      startTime: minutesToTime(startMin),
      endTime: minutesToTime(endMin),
      over: totalMin > available
    };
  }

  // Saved and exported coordinates remain WGS84. China-specific map providers
  // can opt into GCJ-02 at the display boundary through trip.json.
  const GCJ_PI = Math.PI;
  const GCJ_A = 6378245.0;
  const GCJ_EE = 0.00669342162296594323;

  function outOfChina(lat, lng) {
    return lng < 72.004 || lng > 137.8347 || lat < 0.8293 || lat > 55.8271;
  }

  function gcjTransformLat(x, y) {
    let ret = -100 + 2 * x + 3 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
    ret += (20 * Math.sin(6 * x * GCJ_PI) + 20 * Math.sin(2 * x * GCJ_PI)) * 2 / 3;
    ret += (20 * Math.sin(y * GCJ_PI) + 40 * Math.sin(y / 3 * GCJ_PI)) * 2 / 3;
    ret += (160 * Math.sin(y / 12 * GCJ_PI) + 320 * Math.sin(y * GCJ_PI / 30)) * 2 / 3;
    return ret;
  }

  function gcjTransformLng(x, y) {
    let ret = 300 + x + 2 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
    ret += (20 * Math.sin(6 * x * GCJ_PI) + 20 * Math.sin(2 * x * GCJ_PI)) * 2 / 3;
    ret += (20 * Math.sin(x * GCJ_PI) + 40 * Math.sin(x / 3 * GCJ_PI)) * 2 / 3;
    ret += (150 * Math.sin(x / 12 * GCJ_PI) + 300 * Math.sin(x / 30 * GCJ_PI)) * 2 / 3;
    return ret;
  }

  function wgs84ToGcj02(lat, lng) {
    if (outOfChina(lat, lng)) return [lat, lng];
    let dLat = gcjTransformLat(lng - 105, lat - 35);
    let dLng = gcjTransformLng(lng - 105, lat - 35);
    const radLat = lat / 180 * GCJ_PI;
    let magic = Math.sin(radLat);
    magic = 1 - GCJ_EE * magic * magic;
    const sqrtMagic = Math.sqrt(magic);
    dLat = (dLat * 180) / ((GCJ_A * (1 - GCJ_EE)) / (magic * sqrtMagic) * GCJ_PI);
    dLng = (dLng * 180) / (GCJ_A / sqrtMagic * Math.cos(radLat) * GCJ_PI);
    return [lat + dLat, lng + dLng];
  }

  function gcj02ToWgs84(lat, lng) {
    if (outOfChina(lat, lng)) return [lat, lng];
    let wLat = lat;
    let wLng = lng;
    for (let i = 0; i < 6; i += 1) {
      const [gLat, gLng] = wgs84ToGcj02(wLat, wLng);
      wLat += lat - gLat;
      wLng += lng - gLng;
    }
    return [wLat, wLng];
  }

  function toMapCoordinates(lat, lng) {
    return MAP_COORDINATE_SYSTEM === 'gcj02' ? wgs84ToGcj02(lat, lng) : [lat, lng];
  }

  function fromMapCoordinates(lat, lng) {
    return MAP_COORDINATE_SYSTEM === 'gcj02' ? gcj02ToWgs84(lat, lng) : [lat, lng];
  }

  function hasOfflineBase() {
    return Boolean(APP_CONFIG.offlineBase && APP_CONFIG.offlineBase.dataUrl);
  }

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
    return Array.isArray(list) ? list : [];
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
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
    let id = String(raw.id || '').trim();
    if (!id || usedIds.has(id)) id = newId();
    usedIds.add(id);
    const area = AREAS.includes(raw.area) ? raw.area : FALLBACK_AREA;
    const category = CATEGORY[raw.category] ? raw.category : 'custom';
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
      stay: String(raw.stay || '').trim().slice(0, 60),
      route: String(raw.route || '').trim().slice(0, 240),
      description: String(raw.description ?? raw.desc ?? '').trim().slice(0, 800),
      winter: String(raw.winter || '').trim().slice(0, 500),
      source: safeUrl(raw.source || ''),
      coordinateSource: String(raw.coordinateSource || '').trim().slice(0, 120),
      geocodedQuery: String(raw.geocodedQuery || '').trim().slice(0, 240),
      geocodedAt: String(raw.geocodedAt || '').trim().slice(0, 40),
      mapVisible: raw.mapVisible !== false,
      overnightRecommended: raw.overnightRecommended === true,
      overnightNote: String(raw.overnightNote || '').trim().slice(0, 240),
      hidden: raw.hidden === true
    };
  }

  function loadInitialState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const incoming = Array.isArray(parsed) ? parsed : parsed.places;
        if (Array.isArray(incoming) && incoming.length) {
          const used = new Set();
          let places = incoming.map((p) => normalizePlace(p, used)).filter(Boolean);
          if (places.length) {
            let migrated = false;
            // v1 -> v2: keep the user's edits while adding newly supplied Shigatse places.
            const needsPlaceFieldMigration = incoming.some((place) => (
              place && (place.mapVisible === undefined || place.overnightRecommended === undefined)
            ));
            if ((Number(parsed.dataVersion) || 1) < DATA_VERSION || needsPlaceFieldMigration) {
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
            return { places, restored: true, migrated, itinerary, itineraryPlan, tripStart, tripEnd, routeGenerated };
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

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        version: 1,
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
      dom.saveStatus.textContent = `已自动保存到本机 · ${t}`;
      dom.saveStatus.className = 'save-status ok';
    } catch (err) {
      console.warn('写入本地存储失败', err);
      dom.saveStatus.textContent = '浏览器禁止本地保存，请用「导出」备份';
      dom.saveStatus.className = 'save-status warn';
    }
  }

  function initMap() {
    const configuredCenter = Array.isArray(MAP_CONFIG.center) && MAP_CONFIG.center.length >= 2
      ? MAP_CONFIG.center.map(Number) : [];
    const center = configuredCenter.length >= 2 && configuredCenter.every(Number.isFinite)
      ? toMapCoordinates(configuredCenter[0], configuredCenter[1]) : [20, 0];
    ui.base = hasOfflineBase() ? 'art' : 'road';
    map = L.map('map', {
      center,
      zoom: Number(MAP_CONFIG.zoom) || 3,
      minZoom: Number(MAP_CONFIG.minZoom) || 2,
      maxZoom: Number(MAP_CONFIG.maxZoom) || 18,
      zoomSnap: 0.25,
      zoomDelta: 0.5,
      zoomControl: true,
      attributionControl: true,
      worldCopyJump: MAP_PROVIDER !== 'amap'
    });
    activeBaseLayer = createBaseLayer(ui.base).addTo(map);
    L.control.scale({ position: 'bottomleft', imperial: false, maxWidth: 130 }).addTo(map);
    map.on('click', (event) => {
      if (!ui.addMode) return;
      exitAddMode();
      const [lat, lng] = fromMapCoordinates(event.latlng.lat, event.latlng.lng);
      openEditor(null, { lat, lng });
    });
  }

  function defaultBaseLayers() {
    const provider = MAP_PROVIDER || (MAP_COORDINATE_SYSTEM === 'gcj02' ? 'amap' : 'osm');
    if (provider === 'amap') {
      const attribution = '&copy; <a href="https://www.amap.com/" target="_blank" rel="noopener">高德地图</a>';
      return {
        road: {
          url: 'https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}',
          subdomains: ['1', '2', '3', '4'],
          maxZoom: 18,
          attribution
        },
        satellite: {
          layers: [
            {
              url: 'https://webst0{s}.is.autonavi.com/appmaptile?style=6&x={x}&y={y}&z={z}',
              subdomains: ['1', '2', '3', '4'],
              maxZoom: 18,
              attribution
            },
            {
              url: 'https://webst0{s}.is.autonavi.com/appmaptile?style=8&x={x}&y={y}&z={z}',
              subdomains: ['1', '2', '3', '4'],
              maxZoom: 18,
              opacity: 0.92
            }
          ]
        }
      };
    }
    return {
      road: {
        url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>'
      },
      satellite: {
        url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        maxZoom: 19,
        attribution: 'Tiles &copy; <a href="https://www.esri.com/" target="_blank" rel="noopener">Esri</a>'
      }
    };
  }

  function createTileLayer(definition) {
    if (!definition || typeof definition !== 'object' || typeof definition.url !== 'string' || !definition.url.trim()) return null;
    const { url, ...options } = definition;
    return L.tileLayer(url, options);
  }

  function createBaseLayer(kind) {
    if (kind === 'art') {
      const art = APP_CONFIG.offlineBase && typeof APP_CONFIG.offlineBase === 'object' ? APP_CONFIG.offlineBase : {};
      if (art.dataUrl && Array.isArray(art.bounds) && art.bounds.length === 2) {
        const sw = toMapCoordinates(Number(art.bounds[0][0]), Number(art.bounds[0][1]));
        const ne = toMapCoordinates(Number(art.bounds[1][0]), Number(art.bounds[1][1]));
        const overlay = L.imageOverlay(art.dataUrl, [sw, ne], {
          opacity: Number.isFinite(Number(art.opacity)) ? Number(art.opacity) : 1,
          interactive: false,
          attribution: art.attribution || '内置地形底图 · Natural Earth（公有领域）',
          className: 'art-base-overlay'
        });
        overlay.on('error', () => {
          if (ui.base === 'art') {
            setBase('road');
            toast('离线底图加载失败，已切换到在线路网', 'error');
          }
        });
        return overlay;
      }
      kind = 'road';
    }
    function noteOnlineError() {
      if (onlineTileErrorNotified) return;
      onlineTileErrorNotified = true;
      if (hasOfflineBase() && ui.base !== 'art') {
        setBase('art');
        toast('在线底图不可用，已切换到离线底图', 'error');
      } else {
        toast(hasOfflineBase()
          ? '在线底图暂时无法加载，当前可使用内嵌离线底图'
          : '在线底图暂时无法加载，请检查网络后重试', 'error');
      }
      setTimeout(() => { onlineTileErrorNotified = false; }, 16000);
    }
    function online(layer) {
      layer.on('tileerror', noteOnlineError);
      return layer;
    }
    const defaults = defaultBaseLayers();
    const configKind = kind === 'sat' ? 'satellite' : kind;
    const configured = MAP_CONFIG.baseLayers && typeof MAP_CONFIG.baseLayers === 'object'
      ? MAP_CONFIG.baseLayers[configKind] : null;
    const definition = configured || defaults[configKind] || defaults.road;
    if (Array.isArray(definition.layers)) {
      const layers = definition.layers.map(createTileLayer).filter(Boolean).map(online);
      if (layers.length) return L.layerGroup(layers);
    }
    const layer = createTileLayer(definition) || createTileLayer(defaults.road);
    return online(layer);
  }

  function setBase(kind) {
    if (kind === 'art' && !hasOfflineBase()) kind = 'road';
    if (kind === ui.base) return;
    ui.base = kind;
    dom.btnArt.classList.toggle('active', kind === 'art');
    dom.btnRoad.classList.toggle('active', kind === 'road');
    dom.btnSat.classList.toggle('active', kind === 'sat');
    dom.btnArt.setAttribute('aria-pressed', String(kind === 'art'));
    dom.btnRoad.setAttribute('aria-pressed', String(kind === 'road'));
    dom.btnSat.setAttribute('aria-pressed', String(kind === 'sat'));
    if (activeBaseLayer) map.removeLayer(activeBaseLayer);
    activeBaseLayer = createBaseLayer(kind).addTo(map);
  }

  function getVisiblePlaces() {
    const q = ui.search.trim().toLowerCase();
    return state.places.filter((p) => {
      if (p.hidden && !ui.showHidden) return false;
      if (ui.area !== '全部' && p.area !== ui.area) return false;
      if (!ui.categories.has(p.category)) return false;
      if (ui.topOnly && p.priority !== '首选') return false;
      if (ui.selectedOnly && !state.itinerary.includes(p.id)) return false;
      if (!q) return true;
      const haystack = [
        p.name, p.route, p.description, p.winter, p.stay, p.area,
        CATEGORY[p.category]?.label || '', p.priority
      ].join(' ').toLowerCase();
      return haystack.includes(q);
    });
  }

  function sortedForList(places) {
    return [...places].sort((a, b) => {
      const areaDiff = AREAS.indexOf(a.area) - AREAS.indexOf(b.area);
      if (areaDiff !== 0) return areaDiff;
      const pDiff = (PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9);
      if (pDiff !== 0) return pDiff;
      return state.places.indexOf(a) - state.places.indexOf(b);
    });
  }

  function renderAll(options = {}) {
    const visible = getVisiblePlaces();
    if (dom.placeDetailPanel && !dom.placeDetailPanel.hidden) {
      const activePlace = placeById(dom.placeDetailPanel.dataset.placeId);
      if (!activePlace || activePlace.hidden || !visible.some((place) => place.id === activePlace.id)) closePlaceDetail();
    }
    const hiddenCount = state.places.filter((p) => p.hidden).length;
    dom.headerCount.textContent = String(state.places.length);
    dom.topOnly.checked = ui.topOnly;
    dom.selectedOnly.checked = ui.selectedOnly;
    dom.showHidden.checked = ui.showHidden;
    dom.hiddenCount.textContent = hiddenCount ? `(${hiddenCount})` : '';
    dom.clearSearch.hidden = !dom.searchInput.value;
    renderAreaTabs();
    renderCategoryChips();
    dom.clearFilters.hidden = !(ui.area !== '全部' || ui.topOnly || ui.selectedOnly || ui.showHidden || ui.search.trim() || ui.categories.size !== Object.keys(CATEGORY).length);
    dom.resultCount.textContent = `${visible.length} / ${state.places.length} 个地点`;
    renderList(visible);
    renderMarkers(visible);
    renderCustomRoute();
    updateTripBar();
    if (options.fit) fitPlaces(visible.filter((p) => !p.hidden && p.mapVisible !== false));
  }

  function renderAreaTabs() {
    const all = ['全部', ...AREAS];
    dom.areaTabs.innerHTML = all.map((area) => {
      const count = area === '全部' ? state.places.length : state.places.filter((p) => p.area === area).length;
      return `<button type="button" class="area-tab${ui.area === area ? ' active' : ''}" data-area="${esc(area)}" role="tab" aria-selected="${ui.area === area}">${esc(area)}<span class="tab-count">${count}</span></button>`;
    }).join('');
  }

  function renderCategoryChips() {
    dom.categoryChips.innerHTML = Object.entries(CATEGORY).map(([key, meta]) => {
      const count = state.places.filter((p) => p.category === key).length;
      const active = ui.categories.has(key);
      return `<button type="button" class="cat-chip${active ? ' active' : ''}" data-cat="${key}" aria-pressed="${active}" style="--chip-color:${meta.color}"><span class="chip-dot">${meta.glyph}</span>${meta.label}<span class="chip-count">${count}</span></button>`;
    }).join('');
  }

  function renderList(visible) {
    if (!visible.length) {
      dom.placeList.innerHTML = `<div class="empty-state"><div class="empty-glyph">∅</div><h3>没有符合条件的地点</h3><p>换个关键词，或者清除地区与类型筛选。</p><button type="button" class="btn btn-primary" data-clear-filters>清除筛选</button></div>`;
      return;
    }
    const sorted = sortedForList(visible);
    const groups = [];
    for (const area of AREAS) {
      const items = sorted.filter((p) => p.area === area);
      if (items.length) groups.push({ area, items });
    }
    dom.placeList.innerHTML = groups.map(({ area, items }) => {
      const cards = items.map((p) => {
        const meta = CATEGORY[p.category] || CATEGORY.custom;
        const badge = p.priority === '首选' ? '<span class="priority-badge top">首选</span>' : (p.priority === '慎选' ? '<span class="priority-badge caution">慎选</span>' : '');
        const route = p.route || (p.stay ? `建议游玩：${p.stay}` : '点击查看详情');
        const selected = state.itinerary.includes(p.id);
        const images = imagesFor(p);
        const first = images[0];
        const thumb = first ? `<img src="${first.src}" alt="${esc(first.caption || p.name)}" loading="lazy">` : `<span class="thumb-fallback">${meta.glyph}</span>`;
        return `<div class="place-card${p.hidden ? ' is-hidden' : ''}" role="button" tabindex="0" data-place-id="${esc(p.id)}" style="--cat-color:${meta.color}" aria-label="${esc(p.name)}，查看详情">
          <span class="card-thumb${first ? '' : ' no-img'}">${thumb}<span class="thumb-pin" aria-hidden="true">${meta.glyph}</span></span>
          <span class="card-main">
            <span class="card-line"><span class="card-name">${esc(p.name)}</span>${badge}</span>
            <span class="card-route">${esc(route)}</span>
            <span class="card-meta"><span>${meta.label}</span>${p.stay ? `<span class="card-stay">${p.category === 'hub' ? `交通节点 · ${esc(p.stay)}` : `◷ 建议游玩 ${esc(p.stay)}`}</span>` : ''}${p.overnightRecommended ? '<span class="overnight-chip">建议周边住宿</span>' : ''}</span>
          </span>
          <span class="card-actions">
            <button type="button" class="trip-toggle${selected ? ' is-selected' : ''}" data-toggle-id="${esc(p.id)}" data-toggle-kind="card" aria-pressed="${selected}" aria-label="${selected ? `将${esc(p.name)}从行程移除` : `将${esc(p.name)}加入行程`}" title="${selected ? '已加入 · 点击移除' : '加入我的行程'}">${selected ? '✓' : '＋'}</button>
            <button type="button" class="hide-toggle${p.hidden ? ' is-hidden' : ''}" data-hide-id="${esc(p.id)}" aria-pressed="${p.hidden}" aria-label="${p.hidden ? `恢复显示${esc(p.name)}` : `隐藏${esc(p.name)}`}" title="${p.hidden ? '恢复显示' : '隐藏地点'}">${p.hidden ? '◉' : '⊘'}</button>
          </span>
        </div>`;
      }).join('');
      return `<section class="list-group"><div class="group-head"><span class="group-name">${esc(areaLabel(area))}</span><span class="group-count">${items.length}</span></div>${cards}</section>`;
    }).join('');
  }

  function markerIconFor(p) {
    const meta = CATEGORY[p.category] || CATEGORY.custom;
    const isHub = p.category === 'hub';
    const size = isHub ? 28 : 34;
    const topClass = p.priority === '首选' ? ' is-top' : '';
    let orderBadge = '';
    if (state.routeGenerated && state.itinerary.length) {
      const order = state.itinerary.indexOf(p.id);
      if (order >= 0) orderBadge = `<span class="order-badge" title="自选路线第 ${order + 1} 站">${order + 1}</span>`;
      else if (p.id === state.tripStart) orderBadge = '<span class="order-badge endpoint">起</span>';
      else if (p.id === state.tripEnd) orderBadge = '<span class="order-badge endpoint end">终</span>';
    }
    const overnightBadge = p.overnightRecommended ? '<span class="overnight-pin" title="建议在景点周边住宿">宿</span>' : '';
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
      marker.bindTooltip(esc(p.name), {
        direction: 'top',
        offset: [0, p.category === 'hub' ? -25 : -31],
        opacity: 1,
        className: 'trip-tooltip'
      });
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
          customRoadSegments = new Map();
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

  function externalMapSearch(place) {
    const query = `${place.name.replace(/（.*?）/g, '').replace(/[·/]/g, ' ')} ${areaLabel(place.area)}`.trim();
    const searchConfig = MAP_CONFIG.search && typeof MAP_CONFIG.search === 'object' ? MAP_CONFIG.search : {};
    const template = typeof MAP_CONFIG.searchUrlTemplate === 'string'
      ? MAP_CONFIG.searchUrlTemplate
      : (typeof searchConfig.urlTemplate === 'string' ? searchConfig.urlTemplate : '');
    if (template) {
      const url = safeUrl(template
        .replaceAll('{query}', encodeURIComponent(query))
        .replaceAll('{lat}', encodeURIComponent(place.lat))
        .replaceAll('{lng}', encodeURIComponent(place.lng)));
      if (url) return { url, label: searchConfig.label || MAP_CONFIG.searchLabel || '在地图中查看 ↗' };
    }
    if (MAP_PROVIDER === 'amap') {
      return {
        url: `https://uri.amap.com/search?keyword=${encodeURIComponent(query)}`,
        label: '在高德搜索 ↗'
      };
    }
    return {
      url: `https://www.openstreetmap.org/?mlat=${encodeURIComponent(place.lat)}&mlon=${encodeURIComponent(place.lng)}#map=16/${encodeURIComponent(place.lat)}/${encodeURIComponent(place.lng)}`,
      label: '在 OpenStreetMap 中查看 ↗'
    };
  }

  function popupHtml(p) {
    const meta = CATEGORY[p.category] || CATEGORY.custom;
    const images = imagesFor(p);
    const selected = state.itinerary.includes(p.id);
    const stay = p.stay || '视现场安排';
    const stayDisplay = p.category === 'hub' ? `交通节点 · ${stay}` : `建议游玩 ${stay}`;
    const source = safeUrl(p.source);
    const externalMap = externalMapSearch(p);
    const badges = [
      `<span class="popup-tag" style="--tag-color:${meta.color}">${meta.glyph} ${meta.label}</span>`,
      `<span class="popup-tag plain">${esc(areaLabel(p.area))}</span>`,
      p.overnightRecommended ? '<span class="popup-tag overnight-tag">建议周边住宿</span>' : '',
      p.hidden ? '<span class="popup-tag hidden-tag">已隐藏</span>' : '',
      p.priority === '首选' ? '<span class="popup-tag top">首选</span>' : (p.priority === '慎选' ? '<span class="popup-tag caution">慎选</span>' : '')
    ].join('');
    const gallery = images.length ? `<div class="photo-wrap"><div class="photo-strip" aria-label="${images.length > 1 ? '代表性图片，可左右滑动查看' : '代表性图片'}">
      ${images.map((img) => `<figure class="photo-slide">
        <img src="${img.src}" alt="${esc(img.caption || p.name)}" loading="lazy">
        <figcaption><span>${esc(img.caption || p.name)}</span>${img.source ? `<a href="${esc(img.source)}" target="_blank" rel="noopener">${esc(img.credit || '图片')}</a>` : `<span>${esc(img.credit || '')}</span>`}</figcaption>
      </figure>`).join('')}
    </div>${images.length > 1 ? `<span class="photo-count">${images.length} 张 · 左右滑动</span>` : ''}</div>` : `<div class="photo-placeholder"><span>${meta.glyph}</span><small>还没有图片<br>可在编辑中补充备注</small></div>`;
    return `<article class="popup-card">
      ${gallery}
      <div class="popup-body">
        <div class="popup-badges">${badges}</div>
        <h3>${esc(p.name)}</h3>
        <div class="popup-time"><span>◷</span>${esc(stayDisplay)}</div>
        ${p.overnightRecommended && p.overnightNote ? `<p class="overnight-note">${esc(p.overnightNote)}</p>` : ''}
        ${p.route ? `<p class="popup-route"><span>位置</span>${esc(p.route)}</p>` : ''}
        ${p.description ? `<p class="popup-desc">${esc(p.description)}</p>` : ''}
        ${p.winter ? `<div class="popup-winter"><strong>出行贴士</strong><span>${esc(p.winter)}</span></div>` : ''}
        <div class="popup-meta"><span>WGS84 ${p.lat.toFixed(4)}, ${p.lng.toFixed(4)}</span>${p.coordinateSource ? `<span>坐标：${esc(p.coordinateSource)}</span>` : ''}${images[0]?.credit ? `<span>图片：${esc(images[0].credit)}</span>` : ''}</div>
        ${source ? `<p class="popup-source"><a href="${esc(source)}" target="_blank" rel="noopener">参考链接 ↗</a></p>` : ''}
        <div class="popup-actions">
          <button type="button" class="btn btn-small ${selected ? 'btn-selected' : 'btn-route'}" data-toggle-id="${esc(p.id)}" data-toggle-kind="full" aria-pressed="${selected}">${selected ? '✓ 已在行程中' : '＋ 加入行程'}</button>
          <button type="button" class="btn btn-small btn-hide" data-hide-id="${esc(p.id)}" aria-pressed="${p.hidden}">${p.hidden ? '◉ 恢复显示' : '⊘ 隐藏地点'}</button>
          <button type="button" class="btn btn-small btn-primary" data-edit-id="${esc(p.id)}">编辑此地点</button>
          <a class="btn btn-small btn-ghost-link" href="${esc(externalMap.url)}" target="_blank" rel="noopener">${esc(externalMap.label)}</a>
        </div>
      </div>
    </article>`;
  }

  function renderRoutes() {
    if (routeLayer) {
      map.removeLayer(routeLayer);
      routeLayer = null;
    }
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

  function simpleItineraryPath() {
    const path = [];
    const add = (p) => {
      if (p && !path.some((x) => x.id === p.id)) path.push(p);
    };
    add(placeById(state.tripStart));
    for (const id of state.itinerary) {
      if (id === state.tripStart || id === state.tripEnd) continue;
      add(placeById(id));
    }
    add(placeById(state.tripEnd));
    return path;
  }

  function itineraryPath() {
    return state.routeGenerated && plannedRoutePath?.length ? plannedRoutePath : simpleItineraryPath();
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
    const plan = buildRoutePlan(state.itinerary, state.tripStart, state.tripEnd, respectOrder);
    plannedRoutePath = plan.path;
    plannedRouteGroups = plan.groups;
    plannedOvernights = plan.overnights || [];
    return plan;
  }
  function summarizePath(path) {
    let km = 0;
    let minutes = 0;
    let matchedLegs = 0;
    for (let i = 1; i < path.length; i += 1) {
      const segment = customRoadSegments.get(roadSegmentKey(path[i - 1], path[i]));
      const leg = segment?.distanceKm ?? roughRoadKm(path[i - 1], path[i]);
      km += leg;
      minutes += segment?.durationMin ?? (leg / 50 * 60 + (leg > 3 ? 6 : 0));
      if (segment?.source === 'road-network') matchedLegs += 1;
    }
    return {
      km: customRouteStatus === 'ready' || matchedLegs ? Math.round(km) : Math.round(km / 10) * 10,
      hours: Math.round(minutes / 60 * 2) / 2,
      matchedLegs,
      totalLegs: Math.max(path.length - 1, 0)
    };
  }

  function optimizeItineraryOrder(selectedIds, startId, endId) {
    const plan = buildRoutePlan(selectedIds, startId, endId, false);
    plannedRoutePath = plan.path;
    plannedRouteGroups = plan.groups;
    plannedOvernights = plan.overnights || [];
    return plan.orderedIds.length ? plan.orderedIds : selectedIds.slice();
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
    if (navigator.onLine === false || typeof fetch !== 'function') return null;
    const controller = new AbortController();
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
      if (segment.coords.length < 2 || !Number.isFinite(segment.distanceKm)) throw new Error('invalid route geometry');
      customRoadSegments.set(key, segment);
      return segment;
    } catch (err) {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  function customDisplayCoords(path) {
    const display = [];
    const append = (coords) => {
      for (const [lat, lng] of coords) {
        const converted = toMapCoordinates(lat, lng);
        const previous = display[display.length - 1];
        if (!previous || Math.abs(previous[0] - converted[0]) > 1e-9 || Math.abs(previous[1] - converted[1]) > 1e-9) {
          display.push(converted);
        }
      }
    };
    for (let i = 1; i < path.length; i += 1) {
      const from = path[i - 1];
      const to = path[i];
      const segment = customRoadSegments.get(roadSegmentKey(from, to)) || fallbackRoadSegment(from, to);
      append(segment.coords);
    }
    return display;
  }

  function customDisplaySegments(path) {
    const segments = [];
    let previousDay = 1;
    for (let i = 1; i < path.length; i += 1) {
      const from = path[i - 1];
      const to = path[i];
      const fromEntry = planEntryFor(from.id);
      const toEntry = planEntryFor(to.id);
      const day = toEntry?.day || fromEntry?.day || previousDay;
      previousDay = day;
      const segment = customRoadSegments.get(roadSegmentKey(from, to)) || fallbackRoadSegment(from, to);
      segments.push({
        day,
        coords: segment.coords,
        from,
        to,
        source: segment.source
      });
    }
    return segments;
  }

  async function loadItineraryRoad(path) {
    const requestId = ++customRouteRequestId;
    if (!state.routeGenerated || path.length < 2) {
      customRouteStatus = 'fallback';
      renderCustomRoute();
      updateTripBar();
      return;
    }
    customRouteStatus = 'loading';
    renderCustomRoute();
    const legs = path.slice(1).map((to, index) => ({ from: path[index], to }));
    const results = await Promise.all(legs.map(async ({ from, to }) => ({
      key: roadSegmentKey(from, to),
      segment: await fetchRoadSegment(from, to)
    })));
    if (requestId !== customRouteRequestId || !state.routeGenerated) return;
    let matched = 0;
    for (const result of results) {
      if (result.segment) matched += 1;
    }
    customRouteStatus = matched === legs.length ? 'ready' : (matched ? 'partial' : 'fallback');
    updatePlanTimes();
    saveState();
    renderCustomRoute();
    updateTripBar();
    if (dom.itineraryDialog.open) renderItineraryDialog();
    if (customRouteStatus === 'ready') toast('已按公路路网绘制自选路线');
    else if (customRouteStatus === 'partial') toast('部分路段已匹配公路路网，其余保留示意线');
    else toast('在线路网暂不可用，已用直线示意路线');
  }

  function renderCustomRoute() {
    if (customRouteLayer) {
      map.removeLayer(customRouteLayer);
      customRouteLayer = null;
    }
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
    const routeLabel = customRouteStatus === 'ready' ? '沿公路路网' : (customRouteStatus === 'loading' ? '正在匹配公路' : '示意回退');
    if (dom.customLegendLabel) dom.customLegendLabel.textContent = `我的自选路线 · ${routeLabel} · 按天分色`;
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
        dashArray: customRouteStatus === 'ready' ? null : '10 7',
        lineCap: 'round',
        lineJoin: 'round',
        className: `custom-route-line custom-route-day-${segment.day}`
      });
      line.bindTooltip(`<strong>第 ${segment.day} 天 · ${routeLabel}</strong><br><span>${esc(segment.from.name)} → ${esc(segment.to.name)}</span>`, {
        sticky: true,
        opacity: 1,
        className: 'route-tooltip'
      });
      line.addTo(customRouteLayer);
    }
    customRouteLayer.addTo(map);
    dom.customLegend.hidden = false;
  }

  function refreshToggleButtons() {
    document.querySelectorAll('[data-toggle-id]').forEach((btn) => {
      const id = btn.dataset.toggleId;
      const selected = state.itinerary.includes(id);
      btn.classList.toggle('is-selected', selected);
      btn.setAttribute('aria-pressed', String(selected));
      if (btn.dataset.toggleKind === 'full') {
        btn.textContent = selected ? '✓ 已在行程中' : '＋ 加入行程';
      } else {
        btn.textContent = selected ? '✓' : '＋';
        const p = placeById(id);
        btn.title = selected ? '已加入 · 点击移除' : '加入我的行程';
        if (p) btn.setAttribute('aria-label', selected ? `将${p.name}从行程移除` : `将${p.name}加入行程`);
      }
    });
  }

  function updateTripBar() {
    if (!dom.tripBar) return;
    const count = state.itinerary.length;
    dom.tripCount.textContent = `${count} 站`;
    dom.tripBar.classList.toggle('has-trip', count > 0);
    dom.tripBar.classList.toggle('route-ready', Boolean(state.routeGenerated && count));
    if (!count) {
      dom.tripBarHint.textContent = '勾选景点，自动排序并生成路线';
    } else if (state.routeGenerated) {
      const stats = summarizePath(itineraryPath());
      const routeState = customRouteStatus === 'ready' ? '沿公路' : (customRouteStatus === 'loading' ? '匹配公路中' : '示意回退');
      dom.tripBarHint.textContent = `路线已生成 · ${routeState} · 约 ${stats.km} km · 纯驾驶约 ${stats.hours} 小时`;
    } else {
      dom.tripBarHint.textContent = '已选好景点，点开生成路线';
    }
  }

  function renderItineraryDialog() {
    const selected = state.itinerary.map(placeById).filter(Boolean);
    syncItineraryPlanOrder();
    const planByDay = planEntriesByDay();
    const configuredOrder = Array.isArray(APP_CONFIG.endpointOrder) ? APP_CONFIG.endpointOrder : [];
    const configured = configuredOrder.map(placeById).filter((p) => p && !p.hidden);
    const remaining = state.places.filter((p) => p.category === 'hub' && !p.hidden && !configuredOrder.includes(p.id));
    const hubs = [...configured, ...remaining.sort((a, b) => {
      const areaDiff = AREAS.indexOf(a.area) - AREAS.indexOf(b.area);
      return areaDiff || state.places.indexOf(a) - state.places.indexOf(b);
    })];
    const options = ['<option value="">不指定</option>', ...hubs.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}（${esc(areaLabel(p.area))}）</option>`)].join('');
    dom.tripStart.innerHTML = options;
    dom.tripEnd.innerHTML = options;
    dom.tripStart.value = state.tripStart || '';
    dom.tripEnd.value = state.tripEnd || '';
    const has = selected.length > 0;
    dom.itineraryEmpty.hidden = has;
    dom.itineraryMain.hidden = !has;
    dom.itineraryClear.disabled = !has;
    dom.itineraryGenerate.disabled = !has;
    dom.itineraryGenerate.textContent = state.routeGenerated ? '重新优化顺序' : '生成推荐路线';
    if (dom.itineraryAutoPlan) dom.itineraryAutoPlan.disabled = !has;
    if (!has) {
      dom.itineraryList.innerHTML = '';
      dom.itinerarySummary.hidden = true;
      dom.itineraryRouteLine.textContent = '';
      dom.itineraryRouteLine.hidden = true;
      return;
    }
    let sequence = 0;
    const days = [...planByDay.keys()].sort((a, b) => a - b);
    const dayHtml = days.map((day) => {
      const entries = planByDay.get(day) || [];
      const metrics = dayMetrics(day, entries);
      const dayColor = ['#d64b3d', '#2777b5', '#d78a2d', '#29866b', '#7b57a6', '#ba4c7a', '#3b788f'][(day - 1) % 7];
      const items = entries.map((entry) => {
        const p = placeById(entry.placeId);
        if (!p) return '';
        const meta = CATEGORY[p.category] || CATEGORY.custom;
        const index = sequence;
        sequence += 1;
        return `<div class="itinerary-item" draggable="true" data-place-id="${esc(p.id)}" data-day-id="${day}">
          <span class="itin-num" style="--cat-color:${meta.color}">${index + 1}</span>
          <span class="itin-main"><strong>${esc(p.name)}</strong><small>${esc(areaLabel(p.area))} · ${meta.label} · ${p.category === 'hub' ? `交通节点 · ${esc(p.stay || '抵达 / 离开')}` : `◷ 建议游玩 ${esc(p.stay || '视现场安排')}`}</small>
            <span class="itin-controls">
              <label>开始 <input type="time" data-time-id="${esc(p.id)}" value="${esc(entry.startTime)}"></label>
              <label>停留 <input type="number" min="15" max="1440" step="15" data-stay-id="${esc(p.id)}" value="${entry.stayMin}"> 分钟</label>
              <label class="itin-day-control">第 <select data-day-id-select="${esc(p.id)}">${Array.from({ length: Math.max(parseTripDays(), day) }, (_, i) => `<option value="${i + 1}" ${i + 1 === day ? 'selected' : ''}>${i + 1}</option>`).join('')}</select> 天</label>
              <label class="itin-note-control"><input type="text" maxlength="120" data-note-id="${esc(p.id)}" value="${esc(entry.note)}" placeholder="当天备注"></label>
            </span>
          </span>
          <span class="itin-actions">
            <button type="button" class="icon-mini" data-move-id="${esc(p.id)}" data-move="-1" aria-label="上移 ${esc(p.name)}" ${index === 0 ? 'disabled' : ''}>↑</button>
            <button type="button" class="icon-mini" data-move-id="${esc(p.id)}" data-move="1" aria-label="下移 ${esc(p.name)}" ${index === selected.length - 1 ? 'disabled' : ''}>↓</button>
            <button type="button" class="icon-mini remove" data-remove-id="${esc(p.id)}" aria-label="移除 ${esc(p.name)}" title="从行程移除">×</button>
          </span>
        </div>`;
      }).join('');
      const overnight = entries.map((entry) => placeById(entry.placeId)).reverse().find((place) => place?.overnightRecommended);
      return `<section class="itinerary-day" data-day-drop="${day}">
        <div class="itinerary-day-head"><div><strong style="--day-color:${dayColor}">第 ${day} 天</strong><small>${metrics.startTime}–${metrics.endTime} · ${entries.length} 站</small></div><span class="day-stats">${metrics.distanceKm} km · 驾车 ${formatDuration(metrics.travelMin)} · 游玩 ${formatDuration(metrics.stayMin)}</span></div>
        <div class="day-capacity ${metrics.over ? 'is-over' : ''}"><span>总计 ${formatDuration(metrics.totalMin)} / 可用 ${formatDuration(metrics.availableMin)}</span>${metrics.over ? '<b>超出当天可用时间</b>' : '<b>时间可行</b>'}</div>
        <div class="itinerary-day-items">${items}</div>
        ${overnight ? `<div class="day-overnight"><span>⌂</span><div><strong>建议在 ${esc(overnight.name)} 附近住宿</strong><small>${esc(overnight.overnightNote || '减少当天往返，方便第二天继续行程。')}</small></div></div>` : ''}
      </section>`;
    }).join('');
    dom.itineraryList.innerHTML = dayHtml;
    if (state.routeGenerated) {
      const path = itineraryPath();
      const stats = summarizePath(path);
      dom.itineraryRouteLine.innerHTML = path.map((p) => `<span>${esc(p.name)}</span>`).join('<i>→</i>');
      dom.itineraryRouteLine.hidden = false;
      const grouped = plannedRouteGroups.filter((group) => group.grouped);
      const groupingHint = grouped.length
        ? `附近景点已合并为 ${grouped.length} 个路线节点（${grouped.map((group) => `${esc(group.label)} ${group.ids.length} 个`).join('、')}）。`
        : '';
      const overnightHtml = plannedOvernights.length
        ? `<div class="overnight-plan"><strong>建议过夜点</strong><div>${plannedOvernights.map((item) => `<span><b>${esc(item.place.name)}</b><small>${esc(item.note)}</small></span>`).join('')}</div><p>这是根据景点资料给出的周边住宿建议，不代表具体酒店或实时房态。优先在景点附近住宿，减少当天往返。</p></div>`
        : '';
      const dayMetricsHtml = days.map((day) => {
        const metrics = dayMetrics(day, planByDay.get(day) || []);
        return `<span>第${day}天 ${metrics.distanceKm} km · ${formatDuration(metrics.totalMin)}${metrics.over ? ' · 超时' : ''}</span>`;
      }).join('');
      dom.itinerarySummary.innerHTML = `<div class="summary-stats">
          <div><strong>${stats.km} km</strong><span>公路里程估算</span></div>
          <div><strong>${stats.hours} 小时</strong><span>纯驾驶估算</span></div>
          <div><strong>${selected.length} 站</strong><span>自选景点</span></div>
        </div>
        <div class="day-summary">${dayMetricsHtml}</div>
        <p>${groupingHint}${stats.matchedLegs === stats.totalLegs ? '已按公开路网几何绘制路线。' : '在线时按公开路网匹配，未匹配的路段保留直线示意。'} 里程和时长不含游玩停留、火车或航班，出发前仍请用当地导航和交通平台复核。</p>${overnightHtml}`;
      dom.itinerarySummary.hidden = false;
    } else {
      dom.itineraryRouteLine.textContent = '';
      dom.itineraryRouteLine.hidden = true;
      dom.itinerarySummary.hidden = true;
    }
  }

  function openItineraryDialog() {
    closeOtherDialogs(dom.itineraryDialog);
    renderItineraryDialog();
    dom.itineraryDialog.showModal();
  }

  function toggleItinerary(id) {
    const p = placeById(id);
    if (!p) return;
    if (p.hidden) {
      toast('请先恢复显示这个地点，再加入我的行程');
      return;
    }
    const index = state.itinerary.indexOf(id);
    if (index >= 0) state.itinerary.splice(index, 1);
    else state.itinerary.push(id);
    state.itineraryPlan = state.itineraryPlan.filter((entry) => entry.placeId !== id);
    if (index < 0) {
      state.itineraryPlan.push(itineraryPlanEntry(id, state.itinerary.length - 1, new Map(state.places.map((place) => [place.id, place]))));
    }
    syncItineraryPlanOrder();
    if (state.routeGenerated && !state.itinerary.length) {
      state.routeGenerated = false;
      plannedRoutePath = null;
      plannedRouteGroups = [];
      plannedOvernights = [];
      customRouteRequestId += 1;
      customRoadSegments = new Map();
      customRouteStatus = 'idle';
      restoreDefaultRoutesIfAutoHidden();
    } else if (state.routeGenerated) {
      rebuildRoutePlan(true);
    }
    saveState();
    renderList(getVisiblePlaces());
    refreshToggleButtons();
    updateTripBar();
    if (dom.itineraryDialog.open) renderItineraryDialog();
    if (state.routeGenerated) renderMarkers(getVisiblePlaces());
    renderCustomRoute();
    if (state.routeGenerated) loadItineraryRoad(itineraryPath());
  }

  function toggleHidden(id) {
    const p = placeById(id);
    if (!p) return;
    p.hidden = !p.hidden;
    if (p.hidden) {
      if (state.tripStart === id) state.tripStart = '';
      if (state.tripEnd === id) state.tripEnd = '';
    }
    if (p.hidden && state.itinerary.includes(id)) {
      state.itinerary = state.itinerary.filter((item) => item !== id);
      state.itineraryPlan = state.itineraryPlan.filter((entry) => entry.placeId !== id);
      if (!state.itinerary.length) {
        state.routeGenerated = false;
        plannedRoutePath = null;
        plannedRouteGroups = [];
        plannedOvernights = [];
        customRouteStatus = 'idle';
        restoreDefaultRoutesIfAutoHidden();
      }
    }
    if (state.routeGenerated) {
      rebuildRoutePlan(true);
      customRouteRequestId += 1;
      customRoadSegments = new Map();
      customRouteStatus = 'loading';
    }
    saveState();
    closeSheet();
    map.closePopup();
    renderAll({ fit: false });
    if (dom.itineraryDialog.open) renderItineraryDialog();
    if (state.routeGenerated) loadItineraryRoad(itineraryPath());
    toast(p.hidden ? `已隐藏「${p.name}」；勾选“显示已隐藏”可恢复` : `已恢复显示「${p.name}」`);
  }

  function handleGenerateRoute() {
    if (!state.itinerary.length) {
      toast('先选中至少一个想去的地点');
      return;
    }
    state.itinerary = optimizeItineraryOrder(state.itinerary, state.tripStart, state.tripEnd);
    syncItineraryPlanOrder();
    autoAssignItineraryDays();
    state.routeGenerated = true;
    rebuildRoutePlan(true);
    customRouteRequestId += 1;
    customRoadSegments = new Map();
    customRouteStatus = 'loading';
    hideDefaultRoutesForCustom();
    // Keep the map focused on the chosen stops after generation.
    ui.area = '全部';
    ui.categories = new Set(Object.keys(CATEGORY));
    ui.search = '';
    ui.topOnly = false;
    ui.selectedOnly = true;
    ui.showHidden = false;
    dom.searchInput.value = '';
    saveState();
    dom.itineraryDialog.close();
    renderAll({ fit: false });
    renderCustomRoute();
    updateTripBar();
    const path = itineraryPath();
    if (path.length) fitPlaces(path, { maxZoom: 10 });
    loadItineraryRoad(path);
    toast(`已优化为 ${state.itinerary.length} 站，正在匹配沿公路路线`);
  }

  function clearItinerary() {
    if (!state.itinerary.length) return;
    if (!window.confirm('确定清空自选行程吗？只会清空行程勾选，不会删除地点。')) return;
    state.itinerary = [];
    state.itineraryPlan = [];
    state.routeGenerated = false;
    plannedRoutePath = null;
    plannedRouteGroups = [];
    plannedOvernights = [];
    customRouteRequestId += 1;
    customRoadSegments = new Map();
    customRouteStatus = 'idle';
    restoreDefaultRoutesIfAutoHidden();
    saveState();
    renderAll({ fit: false });
    renderCustomRoute();
    updateTripBar();
    if (dom.itineraryDialog.open) renderItineraryDialog();
  }

  function moveItineraryItem(id, delta) {
    const index = state.itinerary.indexOf(id);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= state.itinerary.length) return;
    [state.itinerary[index], state.itinerary[target]] = [state.itinerary[target], state.itinerary[index]];
    syncItineraryPlanOrder();
    if (state.routeGenerated) rebuildRoutePlan(true);
    saveState();
    renderItineraryDialog();
    updateTripBar();
    if (state.routeGenerated) {
      customRouteRequestId += 1;
      customRoadSegments = new Map();
      customRouteStatus = 'loading';
      renderMarkers(getVisiblePlaces());
      renderCustomRoute();
      loadItineraryRoad(itineraryPath());
    }
  }

  function moveItineraryItemToDay(id, day) {
    const entry = planEntryFor(id);
    const targetDay = Math.max(1, Math.round(Number(day) || 1));
    if (!entry || entry.day === targetDay) return;
    entry.day = targetDay;
    const entries = state.itineraryPlan.filter((item) => item.day === targetDay && item.placeId !== id);
    entry.order = entries.length;
    const ordered = state.itineraryPlan.slice().sort((a, b) => a.day - b.day || a.order - b.order);
    state.itinerary = ordered.map((item) => item.placeId);
    syncItineraryPlanOrder();
    updatePlanTimes();
    if (state.routeGenerated) rebuildRoutePlan(true);
    saveState();
    renderItineraryDialog();
    renderCustomRoute();
    updateTripBar();
  }

  function updateItineraryField(id, field, value) {
    const entry = planEntryFor(id);
    if (!entry) return;
    if (field === 'stayMin') entry.stayMin = Math.max(15, Math.min(1440, Math.round(Number(value) || plannerDefaultStay(placeById(id)))));
    else if (field === 'startTime') entry.startTime = minutesToTime(timeToMinutes(value, timeToMinutes(plannerDayStart())));
    else entry[field] = String(value || '').trim().slice(0, 240);
    saveState();
    renderItineraryDialog();
    updateTripBar();
  }

  function removeItineraryItem(id) {
    if (!state.itinerary.includes(id)) return;
    toggleItinerary(id);
  }

  function sanitizeTripRefs() {
    const ids = new Set(state.places.map((p) => p.id));
    state.itinerary = state.itinerary.filter((id) => ids.has(id) && !placeById(id)?.hidden);
    state.itineraryPlan = normalizeItineraryPlan(state.itinerary, state.itineraryPlan, state.places);
    state.itinerary = state.itineraryPlan.map((entry) => entry.placeId);
    if (state.tripStart && (!ids.has(state.tripStart) || placeById(state.tripStart)?.hidden)) state.tripStart = '';
    if (state.tripEnd && (!ids.has(state.tripEnd) || placeById(state.tripEnd)?.hidden)) state.tripEnd = '';
    if (!state.itinerary.length) {
      state.routeGenerated = false;
      plannedRoutePath = null;
      plannedRouteGroups = [];
      plannedOvernights = [];
      customRouteRequestId += 1;
      customRoadSegments = new Map();
      customRouteStatus = 'idle';
      restoreDefaultRoutesIfAutoHidden();
    } else if (state.routeGenerated) {
      rebuildRoutePlan(true);
    }
  }

  function fitPlaces(places, options = {}) {
    if (!places.length) return;
    const bounds = L.latLngBounds(places.map((p) => toMapCoordinates(p.lat, p.lng)));
    map.fitBounds(bounds, {
      paddingTopLeft: options.paddingTopLeft || [38, 56],
      paddingBottomRight: options.paddingBottomRight || [34, 72],
      maxZoom: options.maxZoom ?? 12
    });
  }

  function fitCore() {
    const fitConfig = APP_CONFIG.fit && typeof APP_CONFIG.fit === 'object' ? APP_CONFIG.fit : {};
    const excludedAreas = Array.isArray(fitConfig.excludeAreas) ? fitConfig.excludeAreas : [];
    const excludedCategories = Array.isArray(fitConfig.excludeCategories) ? fitConfig.excludeCategories : ['remote'];
    const excludedPriorities = Array.isArray(fitConfig.excludePriorities) ? fitConfig.excludePriorities : ['慎选'];
    const core = state.places.filter((p) => !excludedCategories.includes(p.category)
      && !excludedAreas.includes(p.area) && !excludedPriorities.includes(p.priority));
    if (core.length) {
      fitPlaces(core, { maxZoom: Number(fitConfig.maxZoom) || 10 });
    } else {
      fitPlaces(state.places);
    }
  }

  function fitVisible() {
    const visible = getVisiblePlaces().filter((p) => !p.hidden);
    if (!visible.length) {
      toast('当前筛选下没有地点');
      return;
    }
    fitPlaces(visible, { maxZoom: 12 });
  }

  function focusPlace(id) {
    const place = placeById(id);
    if (place?.hidden) {
      toast('这个地点已隐藏，先点击右侧的恢复按钮');
      return;
    }
    const marker = markerMap.get(id);
    if (!marker) return;
    const latlng = marker.getLatLng();
    const targetZoom = Math.max(map.getZoom(), ui.base === 'art' ? 8.75 : 14);
    if (isMobile()) {
      map.setView(latlng, targetZoom, { animate: true, duration: 0.45 });
      showSheet(id);
      return;
    }
    map.setView(latlng, targetZoom, { animate: true, duration: 0.45 });
    openPlaceDetail(id);
  }

  function showSheet(id) {
    const p = state.places.find((x) => x.id === id);
    if (!p) return;
    dom.sheetContent.innerHTML = popupHtml(p);
    dom.sheetContent.scrollTop = 0;
    dom.sheetBackdrop.hidden = false;
    dom.mobileSheet.hidden = false;
  }

  function closeSheet() {
    if (!dom.mobileSheet) return;
    dom.mobileSheet.hidden = true;
    dom.sheetBackdrop.hidden = true;
  }

  function openPlaceDetail(id) {
    const place = placeById(id);
    if (!place || isMobile() || !dom.placeDetailPanel) return;
    map.closePopup();
    dom.placeDetailPanel.dataset.placeId = place.id;
    dom.placeDetailPanel.setAttribute('aria-label', `${place.name}详细介绍`);
    dom.placeDetailTitle.textContent = place.name;
    dom.placeDetailContent.innerHTML = popupHtml(place);
    dom.placeDetailPanel.hidden = false;
    // Keep the legacy popup class names on the desktop detail surface so
    // shared content styles and integrations continue to work.
    dom.placeDetailPanel.classList.add('leaflet-popup');
    dom.placeDetailContent.classList.add('leaflet-popup-content');
  }

  function closePlaceDetail() {
    if (!dom.placeDetailPanel) return;
    dom.placeDetailPanel.hidden = true;
    dom.placeDetailPanel.removeAttribute('data-place-id');
    dom.placeDetailPanel.classList.remove('leaflet-popup');
    dom.placeDetailContent.classList.remove('leaflet-popup-content');
    dom.placeDetailContent.innerHTML = '';
  }

  function setSidebarCollapsed(collapsed) {
    if (isMobile()) return;
    ui.sidebarCollapsed = Boolean(collapsed);
    dom.workspace.classList.toggle('sidebar-collapsed', ui.sidebarCollapsed);
    dom.btnSidebarToggle.textContent = ui.sidebarCollapsed ? '›' : '‹';
    dom.btnSidebarToggle.setAttribute('aria-expanded', String(!ui.sidebarCollapsed));
    dom.btnSidebarToggle.setAttribute('aria-label', ui.sidebarCollapsed ? '展开侧边栏' : '收起侧边栏');
    dom.btnSidebarToggle.title = ui.sidebarCollapsed ? '展开侧边栏' : '收起侧边栏';
    window.setTimeout(() => map.invalidateSize({ pan: false }), 240);
  }

  function toast(message, type = 'info') {
    if (!dom.toast) return;
    dom.toast.textContent = message;
    dom.toast.className = `map-toast show ${type}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      dom.toast.className = 'map-toast';
    }, type === 'error' ? 5200 : 2800);
  }

  function setSaveStatus(text, cls = '') {
    dom.saveStatus.textContent = text;
    dom.saveStatus.className = `save-status ${cls}`.trim();
  }

  function setEditMode(on) {
    ui.editMode = Boolean(on);
    dom.btnEditMode.classList.toggle('is-on', ui.editMode);
    dom.btnEditMode.setAttribute('aria-pressed', String(ui.editMode));
    dom.editHint.hidden = !ui.editMode;
    dom.map.classList.toggle('editing', ui.editMode);
    if (!ui.editMode && ui.addMode) exitAddMode();
    renderMarkers(getVisiblePlaces());
    if (ui.editMode) toast('编辑模式：拖拽图钉可改坐标；点图钉后在弹窗里改文字');
  }

  function getGeocoderConfig() {
    const configured = MAP_CONFIG.geocoder || MAP_CONFIG.geocoding;
    if (configured && typeof configured === 'object' && !Array.isArray(configured)) return configured;
    return {
      provider: 'nominatim',
      urlTemplate: 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&accept-language={lang}&q={query}',
      attribution: 'Nominatim / OpenStreetMap'
    };
  }

  function geocoderProviderName(config) {
    return String(config.provider || 'nominatim').toLowerCase();
  }

  function geocoderUrl(query, config) {
    const template = String(config.urlTemplate || '').trim();
    if (!template) return '';
    const language = document.documentElement.lang || 'zh-CN';
    const key = String(config.apiKey || config.key || '');
    return safeUrl(template
      .replaceAll('{query}', encodeURIComponent(query))
      .replaceAll('{lang}', encodeURIComponent(language))
      .replaceAll('{key}', encodeURIComponent(key)));
  }

  function normalizeGeocoderResult(raw, provider, query, index) {
    let lat;
    let lng;
    let name;
    let displayName;
    let area;
    if (provider === 'photon') {
      const coords = raw?.geometry?.coordinates;
      lng = Number(coords?.[0]);
      lat = Number(coords?.[1]);
      const properties = raw?.properties || {};
      name = properties.name || properties.locality || properties.city || properties.street || raw?.name;
      displayName = [properties.name, properties.street, properties.city, properties.state, properties.country]
        .filter(Boolean).join(' · ');
      area = properties.city || properties.county || properties.state || '';
    } else if (provider === 'amap' || provider === 'gaode') {
      const location = String(raw?.location || '').split(',');
      lng = Number(location[0]);
      lat = Number(location[1]);
      name = raw?.name || raw?.address || raw?.district;
      displayName = [raw?.name, raw?.address, raw?.district, raw?.cityname, raw?.adname].filter(Boolean).join(' · ');
      area = raw?.adname || raw?.cityname || raw?.district || '';
    } else {
      lat = Number(raw?.lat);
      lng = Number(raw?.lon ?? raw?.lng);
      name = raw?.name || raw?.display_name?.split(',')[0];
      displayName = raw?.display_name || name;
      area = raw?.address?.city || raw?.address?.county || raw?.address?.state || '';
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
    if (provider === 'amap' || provider === 'gaode') [lat, lng] = gcj02ToWgs84(lat, lng);
    const sourceUrl = safeUrl(raw?.osm_id && raw?.osm_type
      ? `https://www.openstreetmap.org/${String(raw.osm_type).toLowerCase()}/${raw.osm_id}` : '');
    return {
      id: `geocoder-${index}-${Date.now()}`,
      name: String(name || query).trim().slice(0, 80),
      displayName: String(displayName || name || query).trim().slice(0, 240),
      area: String(area || '').trim().slice(0, 80),
      lat: round6(lat),
      lng: round6(lng),
      sourceUrl,
      coordinateSource: provider === 'gaode' ? '高德地理编码' : provider === 'amap' ? '高德地理编码' : provider === 'photon' ? 'Photon' : 'Nominatim',
      query,
      geocodedAt: new Date().toISOString()
    };
  }

  function setGeocoderStatus(message, isError = false) {
    if (!dom.geocoderStatus) return;
    dom.geocoderStatus.textContent = message;
    dom.geocoderStatus.classList.toggle('error', isError);
  }

  function clearGeocoderResults() {
    geocoderResults = [];
    if (geocoderLayer) {
      map.removeLayer(geocoderLayer);
      geocoderLayer = null;
    }
    if (dom.geocoderResults) dom.geocoderResults.innerHTML = '';
  }

  function renderGeocoderResults() {
    if (!dom.geocoderResults) return;
    dom.geocoderResults.innerHTML = geocoderResults.map((result, index) => `<div class="geocoder-result">
      <div class="geocoder-result-main"><strong>${esc(result.name)}</strong><small>${esc(result.displayName)} · ${result.lat.toFixed(5)}, ${result.lng.toFixed(5)}</small></div>
      <div class="geocoder-result-actions"><button type="button" class="btn btn-small btn-ghost" data-geocoder-fill="${index}">填入</button><button type="button" class="btn btn-small btn-primary" data-geocoder-add="${index}">直接加入</button></div>
    </div>`).join('');
    if (!geocoderResults.length) return;
    geocoderLayer = L.layerGroup();
    geocoderResults.forEach((result, index) => {
      const marker = L.circleMarker(toMapCoordinates(result.lat, result.lng), {
        radius: 7, color: '#bd5b3e', weight: 2, fillColor: '#fff7ef', fillOpacity: 0.95
      });
      marker.bindTooltip(`${index + 1}. ${esc(result.name)}`, { direction: 'top', opacity: 1 });
      marker.on('click', () => applyGeocoderResult(result, false));
      marker.addTo(geocoderLayer);
    });
    geocoderLayer.addTo(map);
    if (geocoderResults.length > 1) {
      map.fitBounds(L.latLngBounds(geocoderResults.map((result) => toMapCoordinates(result.lat, result.lng))), { padding: [40, 40], maxZoom: 13 });
    } else {
      map.setView(toMapCoordinates(geocoderResults[0].lat, geocoderResults[0].lng), Math.max(map.getZoom(), 12), { animate: true });
    }
  }

  async function searchGeocoder() {
    const query = dom.fGeoQuery?.value.trim();
    if (!query) {
      setGeocoderStatus('请输入景点、城市或地址。', true);
      return;
    }
    const config = getGeocoderConfig();
    const url = geocoderUrl(query, config);
    if (!url) {
      setGeocoderStatus('当前地图没有配置可用的地理编码服务。', true);
      return;
    }
    if (navigator.onLine === false) {
      setGeocoderStatus('当前处于离线状态，地点搜索需要网络。', true);
      return;
    }
    clearGeocoderResults();
    setGeocoderStatus(`正在通过 ${config.attribution || geocoderProviderName(config)} 搜索…`);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error(`服务返回 ${response.status}`);
      const payload = await response.json();
      const rawResults = geocoderProviderName(config) === 'photon' ? payload?.features : (payload?.pois || payload?.geocodes || payload);
      geocoderResults = (Array.isArray(rawResults) ? rawResults : [])
        .map((raw, index) => normalizeGeocoderResult(raw, geocoderProviderName(config), query, index))
        .filter(Boolean)
        .slice(0, 5);
      renderGeocoderResults();
      setGeocoderStatus(geocoderResults.length ? `找到 ${geocoderResults.length} 个结果，点击地图标记或“填入”。` : '没有找到匹配地点。');
    } catch (error) {
      clearGeocoderResults();
      setGeocoderStatus(error?.name === 'AbortError' ? '搜索超时，请稍后重试。' : '地理编码服务暂时不可用，请核对网络或服务配置。', true);
    } finally {
      clearTimeout(timer);
    }
  }

  function applyGeocoderResult(result, direct = false) {
    if (!result) return;
    dom.fGeoQuery.value = result.query;
    dom.fName.value = result.name;
    dom.fLat.value = result.lat;
    dom.fLng.value = result.lng;
    dom.fRoute.value = result.displayName;
    dom.fSource.value = result.sourceUrl || '';
    dom.fCoordinateSource.value = result.coordinateSource;
    dom.fGeocodedQuery.value = result.query;
    dom.fGeocodedAt.value = result.geocodedAt;
    if (result.area && AREAS.includes(result.area)) dom.fArea.value = result.area;
    clearGeocoderResults();
    setGeocoderStatus('已填入坐标和来源信息。');
    if (direct) submitEditor({ preventDefault() {} });
  }

  function enterAddMode() {
    closeSheet();
    if (!ui.editMode) setEditMode(true);
    ui.addMode = true;
    dom.addBanner.hidden = false;
    dom.btnAdd.classList.add('is-on');
    dom.btnAdd.setAttribute('aria-pressed', 'true');
    dom.map.classList.add('adding');
    dom.map.classList.remove('editing');
    toast('点击地图上的位置，放置一个可编辑的新地点');
  }

  function exitAddMode() {
    ui.addMode = false;
    dom.addBanner.hidden = true;
    dom.btnAdd.classList.remove('is-on');
    dom.btnAdd.setAttribute('aria-pressed', 'false');
    dom.map.classList.remove('adding');
    if (ui.editMode) dom.map.classList.add('editing');
  }

  function openEditor(id, draft = null) {
    closeOtherDialogs(dom.editDialog);
    clearGeocoderResults();
    if (dom.fGeoQuery) dom.fGeoQuery.value = '';
    setGeocoderStatus('');
    dom.editError.hidden = true;
    dom.editError.textContent = '';
    if (id) {
      const p = state.places.find((x) => x.id === id);
      if (!p) return;
      dom.editEyebrow.textContent = 'EDIT PLACE';
      dom.editTitle.textContent = '编辑地点';
      dom.editId.value = p.id;
      dom.fName.value = p.name;
      dom.fArea.value = p.area;
      dom.fCategory.value = p.category;
      dom.fPriority.value = p.priority;
      dom.fLat.value = p.lat;
      dom.fLng.value = p.lng;
      dom.fStay.value = p.stay;
      dom.fRoute.value = p.route;
      dom.fOvernight.checked = p.overnightRecommended;
      dom.fOvernightNote.value = p.overnightNote;
      dom.fDesc.value = p.description;
      dom.fWinter.value = p.winter;
      dom.fSource.value = p.source;
      dom.fCoordinateSource.value = p.coordinateSource || '';
      dom.fGeocodedQuery.value = p.geocodedQuery || '';
      dom.fGeocodedAt.value = p.geocodedAt || '';
      dom.editDelete.hidden = false;
    } else {
      dom.editEyebrow.textContent = 'NEW PLACE';
      dom.editTitle.textContent = '添加地点';
      dom.editId.value = '';
      dom.fName.value = '';
      dom.fArea.value = ui.area !== '全部' ? ui.area : FALLBACK_AREA;
      dom.fCategory.value = 'custom';
      dom.fPriority.value = '可加';
      dom.fLat.value = draft ? round6(draft.lat) : '';
      dom.fLng.value = draft ? round6(draft.lng) : '';
      dom.fStay.value = '';
      dom.fRoute.value = '';
      dom.fOvernight.checked = false;
      dom.fOvernightNote.value = '';
      dom.fDesc.value = '';
      dom.fWinter.value = '';
      dom.fSource.value = '';
      dom.fCoordinateSource.value = '';
      dom.fGeocodedQuery.value = '';
      dom.fGeocodedAt.value = '';
      dom.editDelete.hidden = true;
    }
    dom.editDialog.showModal();
    setTimeout(() => dom.fName.focus(), 30);
  }

  function showEditError(message) {
    dom.editError.textContent = message;
    dom.editError.hidden = false;
  }

  function submitEditor(event) {
    event.preventDefault();
    const id = dom.editId.value;
    const name = dom.fName.value.trim();
    const lat = Number(dom.fLat.value);
    const lng = Number(dom.fLng.value);
    const source = dom.fSource.value.trim();
    if (!name) {
      showEditError('请填写地点名称。');
      dom.fName.focus();
      return;
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      showEditError('请填写有效的纬度（-90～90）和经度（-180～180）。');
      return;
    }
    if (source && !safeUrl(source)) {
      showEditError('参考链接需要以 http:// 或 https:// 开头，或留空。');
      dom.fSource.focus();
      return;
    }
    const payload = {
      name,
      area: dom.fArea.value,
      category: dom.fCategory.value,
      priority: dom.fPriority.value,
      lat: round6(lat),
      lng: round6(lng),
      stay: dom.fStay.value.trim(),
      route: dom.fRoute.value.trim(),
      overnightRecommended: dom.fOvernight.checked,
      overnightNote: dom.fOvernightNote.value.trim(),
      description: dom.fDesc.value.trim(),
      winter: dom.fWinter.value.trim(),
      source: safeUrl(source),
      coordinateSource: dom.fCoordinateSource.value.trim().slice(0, 120),
      geocodedQuery: dom.fGeocodedQuery.value.trim().slice(0, 240),
      geocodedAt: dom.fGeocodedAt.value.trim().slice(0, 40)
    };
    let targetId = id;
    const existing = id ? state.places.find((p) => p.id === id) : null;
    if (existing) {
      Object.assign(existing, payload);
    } else {
      targetId = newId('custom');
      state.places.push({ id: targetId, hidden: false, ...payload });
    }
    saveState();
    dom.editDialog.close();
    renderAll({ fit: false });
    if (state.routeGenerated) {
      rebuildRoutePlan(true);
      customRouteRequestId += 1;
      customRoadSegments = new Map();
      customRouteStatus = 'loading';
      renderCustomRoute();
      loadItineraryRoad(itineraryPath());
    }
    toast(existing ? '地点已更新并保存' : '新地点已添加并保存');
    setTimeout(() => focusPlace(targetId), 100);
  }

  function deleteEditingPlace() {
    const id = dom.editId.value;
    const p = state.places.find((x) => x.id === id);
    if (!p) return;
    if (!window.confirm(`确定删除「${p.name}」吗？此操作不可撤销。`)) return;
    state.places = state.places.filter((x) => x.id !== id);
    sanitizeTripRefs();
    saveState();
    dom.editDialog.close();
    closeSheet();
    renderAll({ fit: false });
    toast('地点已删除');
  }

  function closeOtherDialogs(keep) {
    for (const d of document.querySelectorAll('dialog[open]')) {
      if (d !== keep) d.close();
    }
  }

  function resetMap() {
    if (!window.confirm('确定恢复为初始地图吗？你后来添加、移动或修改的地点会从本机清除。建议先导出 JSON 备份。')) return;
    state.places = cloneInitial();
    state.itinerary = [];
    state.itineraryPlan = [];
    state.tripStart = defaultEndpoint(DEFAULT_START);
    state.tripEnd = defaultEndpoint(DEFAULT_END);
    state.routeGenerated = false;
    plannedRoutePath = null;
    plannedRouteGroups = [];
    plannedOvernights = [];
    customRouteRequestId += 1;
    customRoadSegments = new Map();
    customRouteStatus = 'idle';
    restoreDefaultRoutesIfAutoHidden();
    try { localStorage.removeItem(STORAGE_KEY); } catch {}
    ui.area = '全部';
    ui.categories = new Set(Object.keys(CATEGORY));
    ui.search = '';
    ui.topOnly = false;
    ui.selectedOnly = false;
    ui.showHidden = false;
    dom.searchInput.value = '';
    closeSheet();
    map.closePopup();
    if (ui.addMode) exitAddMode();
    if (ui.editMode) setEditMode(false);
    renderAll({ fit: false });
    fitCore();
    setSaveStatus('已恢复初始地图 · 修改会自动保存在本机', 'ok');
    toast(`已恢复为初始的 ${INITIAL_PLACES.length} 个地点`);
  }

  function resetFilters() {
    ui.area = '全部';
    ui.categories = new Set(Object.keys(CATEGORY));
    ui.search = '';
    ui.topOnly = false;
    ui.selectedOnly = false;
    ui.showHidden = false;
    dom.searchInput.value = '';
    closeSheet();
    map.closePopup();
    renderAll({ fit: true });
  }

  function downloadFile(filename, mime, content) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  function exportPayload() {
    return {
      app: APP_CONFIG.id || 'trip-map',
      version: 1,
      exportedAt: new Date().toISOString(),
      trip: TRIP,
      places: state.places,
      itinerary: state.itinerary,
      itineraryPlan: state.itineraryPlan,
      tripStart: state.tripStart,
      tripEnd: state.tripEnd,
      routeGenerated: state.routeGenerated
    };
  }

  function xmlEsc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'
    }[ch]));
  }

  function cdata(value) {
    return `<![CDATA[${String(value ?? '').replace(/]]>/g, ']]]]><![CDATA[>')}]]>`;
  }

  function hexToKmlColor(hex) {
    const h = hex.replace('#', '');
    return `ff${h.slice(4, 6)}${h.slice(2, 4)}${h.slice(0, 2)}`.toLowerCase();
  }

  function buildKml() {
    const styleXml = Object.entries(CATEGORY).map(([key, meta]) => `
      <Style id="cat-${key}">
        <IconStyle>
          <color>${hexToKmlColor(meta.color)}</color>
          <scale>0.85</scale>
          <Icon><href>http://maps.google.com/mapfiles/kml/shapes/placemark_circle.png</href></Icon>
        </IconStyle>
        <LabelStyle><scale>0.72</scale></LabelStyle>
      </Style>`).join('');
    const folders = AREAS.map((area) => {
      const items = state.places.filter((p) => p.area === area);
      if (!items.length) return '';
      const placemarks = items.map((p) => {
        const meta = CATEGORY[p.category] || CATEGORY.custom;
        const descHtml = `<h3>${esc(p.name)}</h3><p><b>${meta.label} · ${esc(p.area)} · ${esc(p.priority)}</b></p>${p.route ? `<p><b>位置：</b>${esc(p.route)}</p>` : ''}${p.description ? `<p>${esc(p.description)}</p>` : ''}${p.winter ? `<p><b>出行贴士：</b>${esc(p.winter)}</p>` : ''}${p.stay ? `<p><b>建议停留：</b>${esc(p.stay)}</p>` : ''}${p.source ? `<p><a href="${esc(p.source)}">参考链接</a></p>` : ''}`;
        const fields = {
          id: p.id, area: p.area, category: p.category, priority: p.priority,
          stay: p.stay, route: p.route, description: p.description, winter: p.winter, source: p.source,
          coordinateSource: p.coordinateSource, geocodedQuery: p.geocodedQuery, geocodedAt: p.geocodedAt,
          overnightRecommended: p.overnightRecommended ? 'true' : 'false', overnightNote: p.overnightNote,
          mapVisible: p.mapVisible === false ? 'false' : 'true', hidden: p.hidden ? 'true' : 'false'
        };
        const ext = Object.entries(fields).map(([k, v]) => `<Data name="${k}"><value>${xmlEsc(v || '')}</value></Data>`).join('');
        return `<Placemark>
          <name>${xmlEsc(p.name)}</name>
          <description>${cdata(descHtml)}</description>
          <styleUrl>#cat-${esc(p.category)}</styleUrl>
          <ExtendedData>${ext}</ExtendedData>
          <Point><coordinates>${p.lng.toFixed(6)},${p.lat.toFixed(6)},0</coordinates></Point>
        </Placemark>`;
      }).join('\n');
      return `<Folder><name>${xmlEsc(area)}</name>${placemarks}</Folder>`;
    }).join('\n');
    return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
<Document>
  <name>${xmlEsc(TRIP.title)}</name>
  <description>${xmlEsc(`${TRIP.dates} · ${TRIP.route}。${TRIP.note}`)}</description>
  ${styleXml}
  ${folders}
</Document>
</kml>`;
  }

  function buildGeoJson() {
    return JSON.stringify({
      type: 'FeatureCollection',
      name: TRIP.title,
      description: `${TRIP.dates} · ${TRIP.route}`,
      features: state.places.map((p) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [p.lng, p.lat] },
        properties: {
          id: p.id, name: p.name, area: p.area, category: p.category,
          priority: p.priority, stay: p.stay, route: p.route,
          description: p.description, winter: p.winter, source: p.source,
          coordinateSource: p.coordinateSource, geocodedQuery: p.geocodedQuery, geocodedAt: p.geocodedAt,
          overnightRecommended: Boolean(p.overnightRecommended), overnightNote: p.overnightNote,
          mapVisible: p.mapVisible !== false, hidden: Boolean(p.hidden)
        }
      }))
    }, null, 2);
  }

  function buildGpx() {
    const wpts = state.places.map((p) => {
      const desc = [p.route, p.description, p.winter ? `出行贴士：${p.winter}` : ''].filter(Boolean).join(' ');
      return `  <wpt lat="${p.lat.toFixed(6)}" lon="${p.lng.toFixed(6)}">
    <name>${xmlEsc(p.name)}</name>
    <desc>${xmlEsc(desc)}</desc>
    <type>${xmlEsc(CATEGORY[p.category]?.label || '我的地点')}</type>
  </wpt>`;
    }).join('\n');
    return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="${xmlEsc(TRIP.title || 'Travel Map')}" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata><name>${xmlEsc(TRIP.title)}</name><desc>${xmlEsc(`${TRIP.dates} · ${TRIP.route}`)}</desc></metadata>
${wpts}
</gpx>`;
  }

  function csvCell(value) {
    return `"${String(value ?? '').replace(/"/g, '""')}"`;
  }

  function buildCsv() {
    const header = ['name', 'area', 'category', 'priority', 'latitude', 'longitude', 'stay', 'route', 'description', 'winter', 'source', 'coordinateSource', 'geocodedQuery', 'geocodedAt', 'overnightRecommended', 'overnightNote', 'mapVisible', 'hidden'];
    const rows = state.places.map((p) => [
      p.name, p.area, CATEGORY[p.category]?.label || p.category, p.priority,
      p.lat, p.lng, p.stay, p.route, p.description, p.winter, p.source,
      p.coordinateSource, p.geocodedQuery, p.geocodedAt,
      p.overnightRecommended ? 'true' : 'false', p.overnightNote, p.mapVisible === false ? 'false' : 'true', p.hidden ? 'true' : 'false'
    ].map(csvCell).join(','));
    return `\uFEFF${header.join(',')}\n${rows.join('\n')}\n`;
  }

  function exportAs(kind) {
    const stamp = APP_CONFIG.id || 'trip-map';
    try {
      if (kind === 'json') downloadFile(`${stamp}-backup.json`, 'application/json;charset=utf-8', JSON.stringify(exportPayload(), null, 2));
      if (kind === 'kml') downloadFile(`${stamp}.kml`, 'application/vnd.google-earth.kml+xml;charset=utf-8', buildKml());
      if (kind === 'geojson') downloadFile(`${stamp}.geojson`, 'application/geo+json;charset=utf-8', buildGeoJson());
      if (kind === 'gpx') downloadFile(`${stamp}.gpx`, 'application/gpx+xml;charset=utf-8', buildGpx());
      if (kind === 'csv') downloadFile(`${stamp}.csv`, 'text/csv;charset=utf-8', buildCsv());
      toast(`已导出：${kind.toUpperCase()}`);
    } catch (err) {
      console.error(err);
      toast('导出失败，请检查浏览器是否允许下载', 'error');
    }
  }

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
          state.itineraryPlan = normalizeItineraryPlan(meta.itinerary, meta.itineraryPlan, state.places);
          state.itinerary = state.itineraryPlan.map((entry) => entry.placeId);
          state.tripStart = meta.tripStart && ids.has(meta.tripStart) ? meta.tripStart : '';
          state.tripEnd = meta.tripEnd && ids.has(meta.tripEnd) ? meta.tripEnd : '';
          state.routeGenerated = meta.routeGenerated && state.itinerary.length > 0;
        } else {
          state.itinerary = [];
          state.itineraryPlan = [];
          state.tripStart = '';
          state.tripEnd = '';
          state.routeGenerated = false;
        }
      }
      else state.places.push(...normalized);
      customRouteRequestId += 1;
      customRoadSegments = new Map();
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
      toast(`已${replace ? '替换为' : '追加'} ${normalized.length} 个地点并保存`);
    } catch (err) {
      dom.importError.textContent = `导入失败：${err.message}`;
      dom.importError.hidden = false;
    }
  }

  function populateSelects() {
    dom.fArea.innerHTML = AREAS.map((a) => `<option value="${esc(a)}">${esc(areaLabel(a))}</option>`).join('');
    dom.fCategory.innerHTML = Object.entries(CATEGORY).map(([k, meta]) => `<option value="${k}">${esc(meta.label)}</option>`).join('');
    dom.fPriority.innerHTML = PRIORITIES.map((p) => `<option value="${esc(p)}">${esc(p)}</option>`).join('');
  }

  function renderConfiguredChrome() {
    const title = TRIP.title || '旅行地图';
    const subtitle = [TRIP.dateLabel || TRIP.dates, TRIP.route].filter(Boolean).join(' · ');
    document.title = title;
    if (dom.documentTitle) dom.documentTitle.textContent = title;
    if (dom.metaDescription) dom.metaDescription.setAttribute('content', [TRIP.dates, TRIP.route, TRIP.note].filter(Boolean).join('，'));
    if (dom.tripEyebrow) dom.tripEyebrow.textContent = TRIP.eyebrow || title.toUpperCase();
    if (dom.tripTitle) dom.tripTitle.textContent = title;
    if (dom.tripSubtitle) dom.tripSubtitle.textContent = subtitle;
    if (dom.mapSection) dom.mapSection.setAttribute('aria-label', `${title}互动地图`);
    if (dom.itineraryHint) {
      const startName = placeById(DEFAULT_START)?.name;
      const endName = placeById(DEFAULT_END)?.name;
      dom.itineraryHint.textContent = startName && endName
        ? (startName === endName
          ? `默认从“${startName}”出发并返回，起点和终点都可以自行修改。生成路线时，附近地点会合并为路线节点，跨区域会经过必要的换乘或补给点；在线时沿公开路网绘制，断网时保留直线示意。`
          : `默认起点为“${startName}”，终点为“${endName}”，可以自行修改。生成路线时，附近地点会合并为路线节点，跨区域会经过必要的换乘或补给点；在线时沿公开路网绘制，断网时保留直线示意。`)
        : '设置起点和终点后点“生成推荐路线”。生成路线时，附近地点会合并为路线节点。在线时按公开路网绘制沿公路路线，断网时保留直线示意。';
    }
    if (dom.routeLegendRows) {
      const legend = Array.isArray(APP_CONFIG.routeLegend) ? APP_CONFIG.routeLegend : [{ style: 'drive', label: '路线' }];
      dom.routeLegendRows.innerHTML = legend.map((item) => `<div class="legend-row"><span class="legend-line ${esc(item.style || 'drive')}"></span>${esc(item.label || '')}</div>`).join('');
    }
    if (dom.helpContent) {
      const help = APP_CONFIG.help && typeof APP_CONFIG.help === 'object' ? APP_CONFIG.help : {};
      const sections = Array.isArray(help.sections) ? help.sections : [];
      dom.helpContent.innerHTML = sections.map((section) => {
        const titleHtml = section.title ? `<h3>${esc(section.title)}</h3>` : '';
        const ordered = Array.isArray(section.ordered) && section.ordered.length
          ? `<ol>${section.ordered.map((item) => `<li>${esc(item)}</li>`).join('')}</ol>` : '';
        const paragraphs = Array.isArray(section.paragraphs)
          ? section.paragraphs.map((item) => `<p>${esc(item)}</p>`).join('') : '';
        const bullets = Array.isArray(section.bullets) && section.bullets.length
          ? `<ul>${section.bullets.map((item) => `<li>${esc(item)}</li>`).join('')}</ul>` : '';
        const sources = Array.isArray(section.sources) && section.sources.length
          ? `<ul class="help-source-list">${section.sources.map((item) => {
            const href = safeUrl(item.url || item.href);
            return href ? `<li><a href="${esc(href)}" target="_blank" rel="noopener">${esc(item.label || href)}</a></li>` : '';
          }).join('')}</ul>` : '';
        return `<section class="help-section">${titleHtml}${ordered}${paragraphs}${bullets}${sources}</section>`;
      }).join('');
      const fallback = !sections.length ? '<section class="help-section"><p>你可以在地图中筛选、编辑、隐藏地点，也可以组合自选行程并生成路线。</p></section>' : '';
      const sources = Array.isArray(help.sources) && help.sources.length
        ? `<section class="help-section"><h3>数据来源</h3><ul class="help-source-list">${help.sources.map((item) => {
          const href = safeUrl(item.url || item.href);
          return href ? `<li><a href="${esc(href)}" target="_blank" rel="noopener">${esc(item.label || href)}</a></li>` : '';
        }).join('')}</ul></section>` : '';
      dom.helpContent.innerHTML += sources + fallback;
      if (dom.helpTitle) dom.helpTitle.textContent = help.title || '这份地图怎么用';
      dom.helpStart.textContent = help.buttonLabel || '开始探索地图';
    }
  }

  function bindEvents() {
    dom.searchInput.addEventListener('input', () => {
      ui.search = dom.searchInput.value.trim();
      closeSheet();
      renderAll();
    });
    dom.clearSearch.addEventListener('click', () => {
      dom.searchInput.value = '';
      ui.search = '';
      closeSheet();
      renderAll();
      dom.searchInput.focus();
    });
    dom.areaTabs.addEventListener('click', (event) => {
      const btn = event.target.closest('button[data-area]');
      if (!btn) return;
      ui.area = btn.dataset.area;
      closeSheet();
      renderAll({ fit: true });
    });
    dom.categoryChips.addEventListener('click', (event) => {
      const btn = event.target.closest('button[data-cat]');
      if (!btn) return;
      const cat = btn.dataset.cat;
      if (ui.categories.has(cat)) ui.categories.delete(cat);
      else ui.categories.add(cat);
      closeSheet();
      renderAll({ fit: true });
    });
    dom.clearFilters.addEventListener('click', resetFilters);
    dom.topOnly.addEventListener('change', () => {
      ui.topOnly = dom.topOnly.checked;
      closeSheet();
      renderAll({ fit: true });
    });
    dom.selectedOnly.addEventListener('change', () => {
      ui.selectedOnly = dom.selectedOnly.checked;
      closeSheet();
      renderAll({ fit: true });
    });
    dom.showHidden.addEventListener('change', () => {
      ui.showHidden = dom.showHidden.checked;
      closeSheet();
      renderAll({ fit: true });
    });
    dom.placeList.addEventListener('click', (event) => {
      const clear = event.target.closest('[data-clear-filters]');
      if (clear) {
        resetFilters();
        return;
      }
      if (event.target.closest('[data-toggle-id]') || event.target.closest('[data-hide-id]')) return;
      const card = event.target.closest('[data-place-id]');
      if (card) focusPlace(card.dataset.placeId);
    });
    dom.placeList.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      const card = event.target.closest('.place-card');
      if (!card || event.target.closest('button')) return;
      event.preventDefault();
      focusPlace(card.dataset.placeId);
    });
    dom.btnAdd.addEventListener('click', enterAddMode);
    dom.btnCancelAdd.addEventListener('click', exitAddMode);
    dom.btnEditMode.addEventListener('click', () => setEditMode(!ui.editMode));
    dom.btnSidebarToggle.addEventListener('click', () => setSidebarCollapsed(!ui.sidebarCollapsed));
    dom.btnHome.addEventListener('click', fitVisible);
    dom.btnArt.addEventListener('click', () => setBase('art'));
    dom.btnRoad.addEventListener('click', () => setBase('road'));
    dom.btnSat.addEventListener('click', () => setBase('sat'));
    window.addEventListener('offline', () => {
      if (hasOfflineBase() && ui.base !== 'art') {
        setBase('art');
        toast('网络已断开，已切换到离线底图');
      }
    });
    dom.btnRoutes.addEventListener('click', toggleRoutes);
    dom.btnReset.addEventListener('click', resetMap);
    dom.btnImport.addEventListener('click', () => {
      closeOtherDialogs(dom.importDialog);
      dom.importError.hidden = true;
      dom.importError.textContent = '';
      dom.importDialog.showModal();
    });
    dom.btnExport.addEventListener('click', () => {
      closeOtherDialogs(dom.exportDialog);
      dom.exportDialog.showModal();
    });
    dom.btnHelp.addEventListener('click', () => {
      closeOtherDialogs(dom.helpDialog);
      dom.helpDialog.showModal();
    });
    dom.tripBar.addEventListener('click', openItineraryDialog);
    document.addEventListener('click', (event) => {
      const hide = event.target.closest('[data-hide-id]');
      if (hide) {
        toggleHidden(hide.dataset.hideId);
        return;
      }
      const toggle = event.target.closest('[data-toggle-id]');
      if (toggle) {
        toggleItinerary(toggle.dataset.toggleId);
        return;
      }
      const edit = event.target.closest('[data-edit-id]');
      if (edit) openEditor(edit.dataset.editId);
    });
    dom.sheetClose.addEventListener('click', closeSheet);
    dom.sheetBackdrop.addEventListener('click', closeSheet);
    dom.placeDetailClose.addEventListener('click', closePlaceDetail);
    if (typeof mobileQuery.addEventListener === 'function') {
      mobileQuery.addEventListener('change', () => {
        closeSheet();
        map.closePopup();
        renderMarkers(getVisiblePlaces());
      });
    }
    dom.editForm.addEventListener('submit', submitEditor);
    dom.editCancel.addEventListener('click', () => dom.editDialog.close());
    dom.editClose.addEventListener('click', () => dom.editDialog.close());
    dom.editDialog.addEventListener('close', clearGeocoderResults);
    dom.editDelete.addEventListener('click', deleteEditingPlace);
    dom.fGeoSearch.addEventListener('click', searchGeocoder);
    dom.fGeoQuery.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        searchGeocoder();
      }
    });
    dom.geocoderResults.addEventListener('click', (event) => {
      const fill = event.target.closest('[data-geocoder-fill]');
      const add = event.target.closest('[data-geocoder-add]');
      const button = fill || add;
      if (!button) return;
      const result = geocoderResults[Number(button.dataset.geocoderFill ?? button.dataset.geocoderAdd)];
      applyGeocoderResult(result, Boolean(add));
    });
    dom.exportClose.addEventListener('click', () => dom.exportDialog.close());
    dom.exportDialog.addEventListener('click', (event) => {
      const card = event.target.closest('[data-export]');
      if (card) exportAs(card.dataset.export);
    });
    dom.importCancel.addEventListener('click', () => dom.importDialog.close());
    dom.importClose.addEventListener('click', () => dom.importDialog.close());
    dom.importSubmit.addEventListener('click', handleImport);
    dom.helpClose.addEventListener('click', () => dom.helpDialog.close());
    dom.helpStart?.addEventListener('click', () => dom.helpDialog.close());
    dom.itineraryClose.addEventListener('click', () => dom.itineraryDialog.close());
    dom.itineraryBrowse.addEventListener('click', () => dom.itineraryDialog.close());
    dom.itineraryGenerate.addEventListener('click', handleGenerateRoute);
    dom.itineraryAutoPlan.addEventListener('click', () => {
      autoAssignItineraryDays();
      saveState();
      renderItineraryDialog();
      toast('已按每天可用时间重新安排行程');
    });
    dom.itineraryClear.addEventListener('click', clearItinerary);
    dom.itineraryList.addEventListener('click', (event) => {
      const move = event.target.closest('[data-move-id]');
      if (move) {
        moveItineraryItem(move.dataset.moveId, Number(move.dataset.move));
        return;
      }
      const remove = event.target.closest('[data-remove-id]');
      if (remove) removeItineraryItem(remove.dataset.removeId);
    });
    dom.itineraryList.addEventListener('change', (event) => {
      const time = event.target.closest('[data-time-id]');
      if (time) {
        updateItineraryField(time.dataset.timeId, 'startTime', time.value);
        return;
      }
      const stay = event.target.closest('[data-stay-id]');
      if (stay) {
        updateItineraryField(stay.dataset.stayId, 'stayMin', stay.value);
        return;
      }
      const day = event.target.closest('[data-day-id-select]');
      if (day) moveItineraryItemToDay(day.dataset.dayIdSelect, day.value);
      const note = event.target.closest('[data-note-id]');
      if (note) updateItineraryField(note.dataset.noteId, 'note', note.value);
    });
    dom.itineraryList.addEventListener('dragstart', (event) => {
      const item = event.target.closest('.itinerary-item[data-place-id]');
      if (!item || !event.dataTransfer) return;
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', item.dataset.placeId);
      item.classList.add('dragging');
    });
    dom.itineraryList.addEventListener('dragend', (event) => {
      event.target.closest('.itinerary-item')?.classList.remove('dragging');
      dom.itineraryList.querySelectorAll('.drag-over').forEach((element) => element.classList.remove('drag-over'));
    });
    dom.itineraryList.addEventListener('dragover', (event) => {
      const day = event.target.closest('[data-day-drop]');
      if (!day) return;
      event.preventDefault();
      day.classList.add('drag-over');
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    });
    dom.itineraryList.addEventListener('dragleave', (event) => {
      const day = event.target.closest('[data-day-drop]');
      if (day && !day.contains(event.relatedTarget)) day.classList.remove('drag-over');
    });
    dom.itineraryList.addEventListener('drop', (event) => {
      const day = event.target.closest('[data-day-drop]');
      if (!day) return;
      event.preventDefault();
      day.classList.remove('drag-over');
      const id = event.dataTransfer?.getData('text/plain');
      if (id) moveItineraryItemToDay(id, day.dataset.dayDrop);
    });
    dom.tripStart.addEventListener('change', () => {
      state.tripStart = dom.tripStart.value;
      if (state.routeGenerated) rebuildRoutePlan(true);
      saveState();
      if (state.routeGenerated) {
        customRouteRequestId += 1;
        customRoadSegments = new Map();
        customRouteStatus = 'loading';
        renderMarkers(getVisiblePlaces());
        renderCustomRoute();
        loadItineraryRoad(itineraryPath());
      }
      renderItineraryDialog();
      updateTripBar();
    });
    dom.tripEnd.addEventListener('change', () => {
      state.tripEnd = dom.tripEnd.value;
      if (state.routeGenerated) rebuildRoutePlan(true);
      saveState();
      if (state.routeGenerated) {
        customRouteRequestId += 1;
        customRoadSegments = new Map();
        customRouteStatus = 'loading';
        renderMarkers(getVisiblePlaces());
        renderCustomRoute();
        loadItineraryRoad(itineraryPath());
      }
      renderItineraryDialog();
      updateTripBar();
    });
    for (const dialog of document.querySelectorAll('dialog')) {
      dialog.addEventListener('click', (event) => {
        if (event.target === dialog) dialog.close();
      });
    }
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !document.querySelector('dialog[open]')) {
        if (ui.addMode) exitAddMode();
        map.closePopup();
        closePlaceDetail();
        if (!dom.mobileSheet.hidden) closeSheet();
      }
    });
  }

  function init() {
    const ids = [
      'map', 'workspace', 'searchInput', 'clearSearch', 'btnAdd', 'btnEditMode', 'editHint', 'areaTabs', 'categoryChips',
      'clearFilters', 'topOnly', 'selectedOnly', 'showHidden', 'hiddenCount', 'resultCount', 'placeList', 'saveStatus', 'btnReset', 'btnArt', 'btnRoad', 'btnSat',
      'btnRoutes', 'btnHome', 'btnSidebarToggle', 'addBanner', 'btnCancelAdd', 'routeLegend', 'toast', 'btnImport', 'btnExport',
      'btnHelp', 'headerCount', 'documentTitle', 'metaDescription', 'tripEyebrow', 'tripTitle', 'tripSubtitle', 'mapSection', 'itineraryHint', 'routeLegendRows', 'helpContent', 'helpTitle', 'headerCount', 'editDialog', 'editForm', 'editTitle', 'editClose', 'editEyebrow', 'editId',
      'fName', 'fArea', 'fCategory', 'fPriority', 'fLat', 'fLng', 'fStay', 'fRoute', 'fOvernight', 'fOvernightNote', 'fDesc', 'fWinter', 'fSource',
      'fGeoQuery', 'fGeoSearch', 'geocoderStatus', 'geocoderResults', 'fCoordinateSource', 'fGeocodedQuery', 'fGeocodedAt',
      'editError', 'editDelete', 'editCancel', 'exportDialog', 'exportClose', 'importDialog', 'importFile',
      'importMerge', 'importReplace', 'importSubmit', 'importCancel', 'importClose', 'importError',
      'helpDialog', 'helpClose', 'helpStart', 'sheetBackdrop', 'mobileSheet', 'sheetClose', 'sheetContent', 'placeDetailPanel', 'placeDetailTitle', 'placeDetailContent', 'placeDetailClose',
      'tripBar', 'tripCount', 'tripBarHint', 'customLegend', 'customLegendLabel', 'itineraryDialog', 'itineraryClose',
      'itineraryEmpty', 'itineraryBrowse', 'itineraryMain', 'itineraryList', 'itineraryRouteLine',
      'itinerarySummary', 'itineraryClear', 'itineraryGenerate', 'tripStart', 'tripEnd'
      , 'itineraryAutoPlan'
    ];
    for (const id of ids) dom[id] = $(id);
    dom.btnArt.hidden = !hasOfflineBase();
    const loaded = loadInitialState();
    state.places = loaded.places;
    state.itinerary = loaded.itinerary || [];
    state.itineraryPlan = loaded.itineraryPlan || [];
    syncItineraryPlanOrder();
    state.tripStart = loaded.tripStart ?? DEFAULT_START;
    state.tripEnd = loaded.tripEnd ?? DEFAULT_END;
    state.routeGenerated = Boolean(loaded.routeGenerated) && state.itinerary.length > 0;
    if (state.routeGenerated) {
      rebuildRoutePlan(true);
      routesWereAutoHidden = true;
      ui.showRoutes = false;
    }
    populateSelects();
    renderConfiguredChrome();
    initMap();
    bindEvents();
    dom.btnRoutes.classList.toggle('active', ui.showRoutes);
    dom.btnRoutes.setAttribute('aria-pressed', String(ui.showRoutes));
    dom.btnArt.classList.toggle('active', ui.base === 'art');
    dom.btnRoad.classList.toggle('active', ui.base === 'road');
    dom.btnSat.classList.toggle('active', ui.base === 'sat');
    dom.btnArt.setAttribute('aria-pressed', String(ui.base === 'art'));
    dom.btnRoad.setAttribute('aria-pressed', String(ui.base === 'road'));
    dom.btnSat.setAttribute('aria-pressed', String(ui.base === 'sat'));
    renderRoutes();
    renderAll({ fit: false });
    if (state.routeGenerated && state.itinerary.length) {
      customRouteStatus = 'loading';
      fitPlaces(itineraryPath(), { maxZoom: 10 });
      loadItineraryRoad(itineraryPath());
    } else fitCore();
    setSaveStatus(loaded.restored ? '已载入上次修改 · 修改自动保存在本机' : '修改会自动保存在本机浏览器，不会上传', loaded.restored ? 'ok' : '');
    if (loaded.migrated) saveState();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
