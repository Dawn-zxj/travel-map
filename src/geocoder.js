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
      <div class="geocoder-result-actions"><button type="button" class="btn btn-small btn-ghost" data-geocoder-fill="${index}">填入</button><button type="button" class="btn btn-small btn-primary" data-geocoder-add="${index}">新增独立地点</button></div>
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
    if (state.settings.offline || navigator.onLine === false) {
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
    if (!direct && dom.editId.value && !confirm('将替换表单中的名称、坐标和来源。保存后才会生效，继续吗？')) return;
    if (direct && dom.editId.value) openEditor(null, { lat: result.lat, lng: result.lng });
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
