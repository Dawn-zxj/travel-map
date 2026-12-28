  // Workspace controls share the app closure when the standalone page is built.
  const pendingRoads = new Set();
  const roadKey = STORAGE_KEY + '-roads';
  function restoreRoads() {
    try {
      const cached = JSON.parse(localStorage.getItem(roadKey) || '[]');
      for (const [key, leg] of cached) {
        if (leg?.time > Date.now() - 7 * 86400000) customRoadSegments.set(key, leg);
      }
    } catch { /* A cache miss is safe. */ }
    for (const [key, leg] of snapshot?.roads || []) customRoadSegments.set(key, leg);
  }

  function cacheRoads() {
    try {
      const recent = [...customRoadSegments].slice(-80);
      while (recent.length && JSON.stringify(recent).length > 900000) recent.shift();
      localStorage.setItem(roadKey, JSON.stringify(recent));
    } catch { /* Keep the in-memory route when browser storage is full. */ }
  }

  function updateHistoryButtons() {
    $('undo').disabled = !history.can(-1);
    $('redo').disabled = !history.can(1);
  }

  function restoreEdit(delta) {
    const saved = history.move(delta);
    if (!saved) return;
    saved.settings.offline = state.settings.offline;
    Object.assign(state, saved);
    customRouteRequestId++;
    closePlaceDetail();
    closeSheet();
    dayFocus = 0;
    if (state.routeGenerated) hideDefaultRoutesForCustom();
    else restoreDefaultRoutesIfAutoHidden();
    if (!state.itinerary.length) ui.selectedOnly = false;
    saveState(false);
    renderAll();
    if (dom.itineraryDialog.open) renderItineraryDialog();
    if (state.routeGenerated) loadItineraryRoad(itineraryPath());
    toast(delta < 0 ? '已撤销' : '已重做');
  }

  function settingsFrom(raw = {}) {
    const result = journeySettings(raw);
    if (!raw || typeof raw !== 'object') return result;
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw.date) && Number.isFinite(Date.parse(raw.date))) result.date = raw.date;
    if (raw.days > 0) result.days = Math.min(365, Math.max(1, Math.round(raw.days)));
    if (raw.limit > 0) result.limit = Math.min(1440, Math.max(60, Math.round(raw.limit)));
    if (/^\d\d:\d\d$/.test(raw.start)) result.start = minutesToTime(timeToMinutes(raw.start));
    if (['easy', 'fast', 'custom', 'balanced'].includes(raw.pace)) result.pace = raw.pace;
    return result;
  }

  function defaultDate() {
    const parts = String(TRIP.dates).match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})/);
    return parts ? parts.slice(1).map(n => n.padStart(2, '0')).join('-') : '';
  }

  function dateFor(day) {
    const date = state.settings.date || defaultDate();
    if (!date || !Number.isFinite(Date.parse(date))) return '';
    return new Date(Date.parse(date) + (day - 1) * 86400000).toISOString().slice(5, 10).replace('-', '/');
  }

  function renderSettings() {
    $('startDate').value = state.settings.date || defaultDate();
    $('tripDays').value = parseTripDays();
    $('hours').value = plannerAvailableMinutes() / 60;
    $('pace').value = state.settings.pace || 'custom';
    $('dayStart').value = plannerDayStart();
    $('settings').querySelector('summary').textContent = `日程设置　${parseTripDays()} 天 · ${plannerDayStart()} 出发 · 每日 ${plannerAvailableMinutes() / 60} 小时`;
  }

  function changeSettings(event) {
    const pace = event.target === $('hours') ? 'custom' : $('pace').value;
    const presets = { easy: 7, balanced: 9, fast: 11 };
    const days = Math.max(1, Math.min(365, Math.round(Number($('tripDays').value) || 1)));
    if (state.itineraryPlan.some(e => e.fixedDay && e.day > days)) {
      renderSettings();
      return toast('请先调整或解锁超出范围的日期');
    }
    state.settings = settingsFrom({ ...state.settings, days, pace, date: $('startDate').value, start: $('dayStart').value,
      limit: (presets[pace] || Number($('hours').value) || 10) * 60 });
    if (event.target === $('pace')) {
      for (const entry of state.itineraryPlan) {
        if (!entry.manualStay) entry.stayMin = plannerDefaultStay(placeById(entry.placeId));
      }
    }
    if (event.target !== $('startDate')) autoAssignItineraryDays();
    saveState();
    renderItineraryDialog();
    renderAll();
  }

  function exportMap() {
    const keys = new Set(timeline.legs.map(leg => roadSegmentKey(leg.from, leg.to)));
    const shared = { ...state, settings: { ...state.settings, offline: true }, dataVersion: DATA_VERSION };
    if ($('lightShare').checked) {
      shared.places = state.places.map(p => ({ ...p, photo: '' }));
      shared.itineraryPlan = state.itineraryPlan.map(e => ({ ...e, hotel: '', note: '', fare: 0, room: 0, cost: 0 }));
      Object.assign(shared.settings, { budget: 0, extras: 0, returnFare: 0 });
    }
    const data = { key: newId('shared'), state: shared,
      roads: [...customRoadSegments].filter(([key]) => keys.has(key)) };
    const html = originalHtml.replace(/(<script id="tripSnapshot" type="application\/json">)[\s\S]*?(<\/script>)/,
      (_, open, close) => open + JSON.stringify(data).replace(/</g, '\\u003c') + close);
    downloadFile(`${TRIP.title}-我的地图.html`, 'text/html;charset=utf-8', html);
    dom.exportDialog.close();
  }

  function printPlan() {
    if (!state.itinerary.length) {
      dom.exportDialog.close();
      return toast('请先选择行程地点');
    }
    $('printPlan').innerHTML = `<h1>${esc(TRIP.title)}</h1><p>${esc(placeById(state.tripStart)?.name || '自由出发')} → ${esc(placeById(state.tripEnd)?.name || '自由结束')} · 约 ${timeline.km} km · 全程 ${money(timeline.budget.total)} · 人均 ${money(timeline.budget.perPerson)} · 其他 ${money(state.settings.extras)}</p>` +
      [...planEntriesByDay()].map(([day, entries]) => {
        const m = dayMetrics(day);
        return `<section><h2>第 ${day} 天　${dateFor(day)}　${m.startTime}–${m.endTime}</h2>
          <p>${m.distanceKm} km · 在途约 ${formatDuration(m.travelMin)} · ${money(m.cost)}${m.returnTrip ? " · 返程" + modeNames[state.settings.returnMode] : ""} ${m.over ? ' · 请复核时间安排' : ''}</p>
          ${entries.map(e => `<p>${modeNames[e.transportFromPrevious]} ${formatDuration(e.incomingMin)} → ${e.startOffset ? "+" + e.startOffset + "天 " : ""}${e.startTime}${e.conflict ? "（预计 " + e.arrival + " 到）" : ""}　<b>${esc(placeById(e.placeId).name)}</b>　${formatDuration(e.stayMin)}　${esc(e.note)} ${e.sleep ? " · 宿 " + esc(e.hotel || placeById(e.hotelId)?.name || "附近") : ""}</p>`).join('')}</section>`;
      }).join('') + '<p>未匹配的路段按直线估算，出行前请复核交通和开放时间。</p>';
    dom.exportDialog.close();
    window.print();
  }

  const variantKey = STORAGE_KEY + '-variants';
  let variants = [];
  try {
    const data = JSON.parse(localStorage.getItem(variantKey) || '[]');
    if (Array.isArray(data)) variants = data.filter(item => item?.plan?.length);
  } catch { /* Older browsers can deny storage. */ }

  function renderVariants() {
    $('variants').querySelector('summary').textContent = `方案比较 · 已保存 ${variants.length} 份`;
    $('variantSave').disabled = !state.itinerary.length;
    $('variantList').innerHTML = variants.map((v, index) => `<div class="variant-item">
      <div><strong>${esc(v.name)}</strong><small>${esc(v.stats)}</small></div>
      <button class="btn btn-ghost" data-load="${index}">载入</button>
      <button class="text-btn" data-forget="${index}">删除</button></div>`).join('');
  }

  function writeVariants(next) {
    try {
      localStorage.setItem(variantKey, JSON.stringify(next));
      variants = next;
      renderVariants();
    } catch { toast('无法保存方案，请检查浏览器存储空间', 'error'); }
  }

  function saveVariant() {
    if (!state.itinerary.length) return;
    const name = $('variantName').value.trim() || '方案 ' + (variants.length + 1);
    const stats = `${state.itinerary.length} 站 · ${timeline.daily.size} 天有安排 · ${timeline.km} km · 在途 ${formatDuration(timeline.minutes)} · ${money(timeline.budget.total)} · ${[...timeline.daily.values()].filter(d => d.over).length} 天需复核`;
    const variant = JSON.parse(JSON.stringify({ name, stats, plan: state.itineraryPlan,
      start: state.tripStart, end: state.tripEnd, settings: state.settings, generated: state.routeGenerated }));
    writeVariants([...variants, variant]);
    $('variantName').value = '';
  }

  function variantAction(event) {
    const { load, forget } = event.target.dataset;
    if (forget !== undefined && confirm('删除此方案？当前行程会保留。')) {
      writeVariants(variants.filter((_, i) => i !== Number(forget)));
    }
    if (load === undefined) return;
    const variant = variants[Number(load)];
    const plan = normalizeItineraryPlan([], variant.plan, state.places);
    if (plan.length !== variant.plan.length || [variant.start, variant.end].some(id => id && (!placeById(id) || placeById(id).hidden))) {
      return toast('该方案含已隐藏或已删除的地点，请先恢复地点', 'error');
    }
    state.itineraryPlan = plan;
    state.tripStart = variant.start;
    state.tripEnd = variant.end;
    state.settings = settingsFrom({ ...variant.settings, offline: state.settings.offline });
    state.routeGenerated = variant.generated;
    dayFocus = 0;
    customRouteRequestId++;
    if (state.routeGenerated) hideDefaultRoutesForCustom();
    else restoreDefaultRoutesIfAutoHidden();
    $('variants').open = false;
    commitOrder();
    fitPlaces(itineraryPath());
  }

  function renderDayTabs(days) {
    $('dayTabs').innerHTML = days.length ? [0, ...days].map(day =>
      `<button data-day="${day}" aria-pressed="${dayFocus === day}">${day ? 'D' + day : '全部'}</button>`).join('') : '';
  }

  function applyDayFocus() {
    for (const el of dom.itineraryList.querySelectorAll('[data-day-drop]')) {
      el.hidden = !!dayFocus && Number(el.dataset.dayDrop) !== dayFocus;
    }
  }

  function focusDay(day) {
    dayFocus = day;
    applyDayFocus();
    renderDayTabs([...timeline.daily.keys()]);
    renderCustomRoute();
    const points = customDisplaySegments().flatMap(l => [l.from, l.to]);
    if (points.length) fitPlaces(points, {includeRoads: true, maxZoom: ui.base === 'art' ? 9 : 12});
    else fitPlaces(state.itineraryPlan.filter(e => !day || e.day === day).map(e => placeById(e.placeId)));
    if (isMobile()) {
      setDrawer(1);
      if (points.length) requestAnimationFrame(() => fitPlaces(points, {includeRoads: true}));
    }
  }

  function setDrawer(level) {
    dom.workspace.dataset.drawer = String(Math.max(0, Math.min(2, level)));
    if (isMobile()) requestAnimationFrame(() => map.invalidateSize({pan: false}));
  }

  function setMode(mode) {
    dom.workspace.dataset.mode = mode;
    if (mode === 'preview') closePlaceDetail();
    for (const button of document.querySelectorAll('[data-mode]')) {
      if (button.tagName === 'BUTTON') button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
    }
    if (isMobile()) setDrawer(mode === 'plan' ? 2 : 1);
    requestAnimationFrame(() => {
      map.invalidateSize({pan: false});
      if (mode === 'plan' && state.itinerary.length) fitPlaces(itineraryPath(), {maxZoom: ui.base === 'art' ? 9 : 12});
    });
  }

  function highlightCard(id) {
    for (const card of dom.placeList.querySelectorAll('.place-card')) card.classList.toggle('current', card.dataset.placeId === id);
  }

  function drawLabels() {
    const pane = $('mapLabels');
    pane.replaceChildren();
    if (ui.base !== 'art' || !clusterLayer) return;
    const {x: w, y: h} = map.getSize();
    const occupied = [];
    const mapBox = dom.map.getBoundingClientRect();
    const pins = [...dom.map.querySelectorAll('.leaflet-marker-icon')].map(el => el.getBoundingClientRect());
    const zoom = map.getZoom();
    const visible = getVisiblePlaces().filter(p => !p.hidden);
    const points = [...visible.filter(p => p.category === 'hub'), ...visible.filter(p => p.category !== 'hub' && (zoom >= 9 || p.priority === '首选' || state.itinerary.includes(p.id)))];
    for (const p of points) {
      const {x, y} = map.latLngToContainerPoint(toMapCoordinates(p.lat, p.lng));
      const name = p.name.split(/[·（(]/)[0].trim().replace(/(市区|县城)$/, '');
      if (!name) continue;
      const width = name.length * 14 + 16;
      const anchor = markerMap.get(p.id);
      const parent = anchor && clusterLayer?.getVisibleParent(anchor);
      const top = Math.max(y + 9, parent ? map.latLngToContainerPoint(parent.getLatLng()).y + 24 : y + 9);
      if (x < width / 2 || x > w - width / 2 || y < 50 || y > h - 56 ||
          occupied.some(pos => Math.abs(x - pos.x) < (width + pos.width) / 2 && Math.abs(top - pos.top) < 24)) continue;
      const el = document.createElement('span');
      el.textContent = name;
      el.className = p.category === 'hub' ? 'city' : '';
      el.style.left = x + 'px';
      const left = mapBox.left + x - width / 2;
      if (top > h - 40 || pins.some(box => left < box.right + 2 && left + width > box.left - 2 &&
        top + mapBox.top < box.bottom + 2 && top + mapBox.top + 21 > box.top - 2)) continue;
      el.style.top = top + 'px';
      pane.append(el);
      occupied.push({x, top, width});
    }
  }

  function bindAtlas() {
    updateHistoryButtons();
    $('variantSave').onclick = saveVariant;
    $('variantList').onclick = variantAction;
    setMode('explore');
    $('undo').onclick = () => restoreEdit(-1);
    $('redo').onclick = () => restoreEdit(1);
    $('settings').onchange = changeSettings;
    $('dayTabs').onclick = event => {
      const btn = event.target.closest('[data-day]');
      if (btn) focusDay(Number(btn.dataset.day));
    };
    $('moreFilters').onclick = event => {
      dom.categoryChips.hidden = !dom.categoryChips.hidden;
      event.currentTarget.setAttribute('aria-expanded', String(!dom.categoryChips.hidden));
      if (isMobile()) setDrawer(2);
    };
    $('geoLookup').onclick = () => {
      openEditor(null);
      dom.fGeoQuery.value = ui.search;
      searchGeocoder();
    };
    document.querySelector('.modes').onclick = event => {
      const button = event.target.closest('button');
      if (!button) return;
      const mode = button.dataset.mode;
      if (mode === 'plan') return openItineraryDialog();
      if (dom.itineraryDialog.open) dom.itineraryDialog.close();
      if (!isMobile()) setSidebarCollapsed(mode === 'preview');
      setMode(mode);
      if (mode === 'preview') setTimeout(() => {
        if (state.routeGenerated) fitPlaces(itineraryPath());
        else fitVisible();
      }, 260);
    };
    dom.itineraryDialog.addEventListener('close', () => {
      if (!dom.itineraryDialog.open && dom.workspace.dataset.mode === 'plan') setMode('explore');
      dayFocus = 0;
      renderCustomRoute();
    });
    for (const grip of document.querySelectorAll('.grip')) {
      let start;
      grip.onpointerdown = e => { start = e.clientY; grip.setPointerCapture(e.pointerId); };
      grip.onpointerup = e => {
        const level = Number(dom.workspace.dataset.drawer);
        const dy = e.clientY - start;
        setDrawer(Math.abs(dy) < 15 ? (level + 1) % 3 : level - Math.sign(dy));
      };
      grip.onclick = e => { if (!e.detail) setDrawer((Number(dom.workspace.dataset.drawer) + 1) % 3); };
    }
    dom.searchInput.addEventListener('focus', () => { if (isMobile()) setDrawer(2); });
    dom.btnAdd.addEventListener('click', () => { if (isMobile()) setDrawer(0); });
    map.on('movestart', () => $('mapLabels').replaceChildren());
    map.on('moveend resize zoomend', drawLabels);
    new ResizeObserver(() => map.invalidateSize({pan: false})).observe(dom.map);
    mobileQuery.addEventListener('change', () => {
      if (!dom.itineraryDialog.open) setMode('explore');
      if (ui.sidebarCollapsed) setSidebarCollapsed(false);
      if (state.routeGenerated) requestAnimationFrame(() => fitPlaces(itineraryPath()));
    });
    document.addEventListener('keydown', event => {
      if (!(event.ctrlKey || event.metaKey) || event.target.closest('input,textarea,select') || document.querySelector('dialog:modal')) return;
      if (!['z', 'y'].includes(event.key.toLowerCase())) return;
      event.preventDefault();
      restoreEdit(event.shiftKey || event.key.toLowerCase() === 'y' ? 1 : -1);
    });
  }
