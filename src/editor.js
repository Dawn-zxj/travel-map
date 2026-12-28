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
    resetPhoto(id && placeById(id));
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
    if (!dom.editDialog.open) dom.editDialog.showModal();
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
    if (!dom.fLat.value.trim() || !dom.fLng.value.trim() || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      showEditError('请填写有效的纬度（-90～90）和经度（-180～180）。');
      return;
    }
    if (source && !safeUrl(source)) {
      showEditError('参考链接需要以 http:// 或 https:// 开头，或留空。');
      dom.fSource.focus();
      return;
    }
    if ($('fHoursUrl').value.trim() && !safeUrl($('fHoursUrl').value)) return showEditError('请填写有效的公告链接。');
    const payload = {
      photo: editedPhoto,
      hours: $('fHours').value.trim(),
      hoursUrl: safeUrl($('fHoursUrl').value),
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
      if (existing.stay !== payload.stay) {
        for (const key of ['stayMin', 'stayMax', 'recommendedStay']) delete existing[key];
        const entry = planEntryFor(id);
        if (entry && !entry.manualStay) entry.stayMin = plannerDefaultStay(payload);
      }
      Object.assign(existing, payload);
    } else {
      targetId = newId('custom');
      state.places.push({ id: targetId, hidden: false, mapVisible: true, ...payload });
    }
    saveState();
    dom.editDialog.close();
    renderAll({ fit: false });
    if (state.routeGenerated) {
      rebuildRoutePlan(true);
      customRouteRequestId += 1;
      customRouteStatus = 'loading';
      renderCustomRoute();
      loadItineraryRoad(itineraryPath());
    }
    if (!getVisiblePlaces().some(place => place.id === targetId)) resetFilters();
    if (!dom.saveStatus.classList.contains('warn')) toast(existing ? '地点已更新并保存' : '新地点已添加并保存');
    setTimeout(() => focusPlace(targetId), 100);
  }

  function deleteEditingPlace() {
    const id = dom.editId.value;
    const p = state.places.find((x) => x.id === id);
    if (!p) return;
    if (!window.confirm(`确定删除「${p.name}」吗？它也会从当前行程中移除。`)) return;
    state.places = state.places.filter((x) => x.id !== id);
    sanitizeTripRefs();
    saveState();
    dom.editDialog.close();
    closeSheet();
    renderAll({ fit: false });
    if (state.routeGenerated) loadItineraryRoad(itineraryPath());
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
    state.itineraryPlan = [];
    state.tripStart = defaultEndpoint(DEFAULT_START);
    state.tripEnd = defaultEndpoint(DEFAULT_END);
    state.routeGenerated = false;
    plannedRoutePath = null;
    plannedRouteGroups = [];
    plannedOvernights = [];
    customRouteRequestId += 1;
    customRouteStatus = 'idle';
    restoreDefaultRoutesIfAutoHidden();
    state.settings = settingsFrom({offline: state.settings.offline});
    saveState();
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
    if (!dom.saveStatus.classList.contains('warn')) setSaveStatus('已恢复初始地图 · 修改会自动保存在本机', 'ok');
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
