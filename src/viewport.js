  function fitPlaces(places, options = {}) {
    if (!places.length) return;
    const bounds = L.latLngBounds(places.map((p) => toMapCoordinates(p.lat, p.lng)));
    if (state.routeGenerated && (places === plannedRoutePath || options.includeRoads)) {
      for (const leg of customDisplaySegments()) {
        for (const [lat, lng] of leg.coords) bounds.extend(toMapCoordinates(lat, lng));
      }
    }
    map.invalidateSize({ pan: false });
    const short = map.getSize().y < 260;
    map.fitBounds(bounds, {
      animate: false,
      paddingTopLeft: options.paddingTopLeft || (short ? [25, 38] : [48, 78]),
      paddingBottomRight: options.paddingBottomRight || (short ? [24, 26] : [50, 60]),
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
    if (ui.selectedOnly && state.routeGenerated) return fitPlaces(itineraryPath());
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
    if (!place) return;
    const marker = markerMap.get(id);
    const latlng = marker?.getLatLng() || L.latLng(...toMapCoordinates(place.lat, place.lng));
    const targetZoom = Math.max(map.getZoom(), ui.base === 'art' ? 8.75 : 14);
    if (isMobile()) {
      map.setView(latlng, targetZoom, { animate: true, duration: 0.45 });
      showSheet(id);
      return;
    }
    map.setView(latlng, targetZoom, { animate: false });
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
    dom.placeDetailContent.scrollTop = 0;
    const ll = L.latLng(...toMapCoordinates(place.lat, place.lng));
    const w = map.getSize().x - dom.placeDetailPanel.offsetWidth - 16;
    map.panTo(map.containerPointToLatLng(map.latLngToContainerPoint(ll)
      .add([(map.getSize().x - w) / 2, 0])), { animate: false });
    highlightCard(id);
  }

  function closePlaceDetail() {
    if (!dom.placeDetailPanel) return;
    highlightCard(null);
    dom.placeDetailPanel.hidden = true;
    dom.placeDetailPanel.removeAttribute('data-place-id');
    dom.placeDetailPanel.classList.remove('leaflet-popup');
    dom.placeDetailContent.classList.remove('leaflet-popup-content');
    dom.placeDetailContent.innerHTML = '';
  }

  function setSidebarCollapsed(collapsed) {
    if (isMobile()) return;
    ui.sidebarCollapsed = Boolean(collapsed);
    if (collapsed && dom.itineraryDialog.open) dom.itineraryDialog.close();
    setMode(collapsed ? 'preview' : 'explore');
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
