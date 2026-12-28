(() => {
  'use strict';

  const APP_CONFIG = window.__APP_CONFIG__ && typeof window.__APP_CONFIG__ === 'object'
    ? window.__APP_CONFIG__ : {};
  const INITIAL_PLACES = window.__TRIP_DATA__ || [];
  const ROUTE_DATA = window.__ROUTE_DATA__ || [];
  const IMAGE_DATA = window.__IMAGE_DATA__ || {};
  const snapshot = JSON.parse(document.getElementById('tripSnapshot').textContent);
  let originalHtml;
  const STORAGE_KEY = snapshot?.key || String(APP_CONFIG.storageKey || `${APP_CONFIG.id || 'trip-map'}-v1`);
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

  /*__FEATURES__*/

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
