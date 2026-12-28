  function initMap() {
    const configuredCenter = Array.isArray(MAP_CONFIG.center) && MAP_CONFIG.center.length >= 2
      ? MAP_CONFIG.center.map(Number) : [];
    const center = configuredCenter.length >= 2 && configuredCenter.every(Number.isFinite)
      ? toMapCoordinates(configuredCenter[0], configuredCenter[1]) : [20, 0];
    ui.base = hasOfflineBase() ? 'art' : state.settings.offline ? 'blank' : 'road';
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
    if (kind === 'blank' || state.settings.offline) return L.layerGroup();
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
    if (state.settings.offline && kind !== 'art') kind = 'blank';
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
    drawLabels();
  }
