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
    document.querySelector('button[data-mode="plan"]').dataset.count = count || '';
    dom.tripCount.textContent = `${count} 站`;
    dom.tripBar.classList.toggle('has-trip', count > 0);
    dom.tripBar.classList.toggle('route-ready', Boolean(state.routeGenerated && count));
    if (!count) {
      dom.tripBarHint.textContent = '勾选景点，自动排序并生成路线';
    } else if (state.routeGenerated) {
      const stats = summarizePath(itineraryPath());
      const routeState = travelLabel();
      dom.tripBarHint.textContent = `路线已生成 · ${routeState} · 约 ${stats.km} km · 在途约 ${stats.hours} 小时`;
    } else {
      dom.tripBarHint.textContent = '已选好景点，点开生成路线';
    }
  }

  function renderItineraryDialog() {
    renderSettings();
    renderBudget();
    renderVariants();
    const selected = state.itinerary.map(placeById).filter(Boolean);
    const planByDay = planEntriesByDay();
    const configuredOrder = Array.isArray(APP_CONFIG.endpointOrder) ? APP_CONFIG.endpointOrder : [];
    const configured = configuredOrder.map(placeById).filter((p) => p && !p.hidden);
    const remaining = state.places.filter((p) => p.category === 'hub' && !p.hidden && !configuredOrder.includes(p.id));
    const hubs = [...configured, ...remaining.sort((a, b) => {
      const areaDiff = AREAS.indexOf(a.area) - AREAS.indexOf(b.area);
      return areaDiff || state.places.indexOf(a) - state.places.indexOf(b);
    })];
    const hubIds = new Set(hubs.map(p => p.id));
    hubs.push(...state.places.filter(p => !p.hidden && !hubIds.has(p.id)));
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
    dom.itineraryGenerate.textContent = state.settings.preserveOrder ? '按当前顺序生成' : state.routeGenerated ? '优化每日顺序' : '生成推荐路线';
    if (dom.itineraryAutoPlan) dom.itineraryAutoPlan.disabled = !has;
    if (!has) {
      renderDayTabs([]);
      dom.itineraryList.innerHTML = '';
      dom.itinerarySummary.hidden = true;
      dom.itineraryRouteLine.textContent = '';
      dom.itineraryRouteLine.hidden = true;
      return;
    }
    let sequence = 0;
    const days = [...planByDay.keys()].sort((a, b) => a - b);
    renderDayTabs(days);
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
          <span class="itin-main"><button type="button" class="visit-name" data-visit="${esc(p.id)}">${esc(p.name)} ↗</button><small>${esc(areaLabel(p.area))} · ${meta.label} · ${p.category === 'hub' ? `交通节点 · ${esc(p.stay || '抵达 / 离开')}` : `◷ 建议游玩 ${esc(p.stay || '视现场安排')}`}</small>
            <span class="itin-controls">
              <label>开始${entry.startOffset && !entry.conflict ? ` +${entry.startOffset}天` : ""} <input type="time" data-time-id="${esc(p.id)}" value="${esc(entry.startTime)}" class="${entry.locked ? 'fixed' : ''}"></label>
              <label>停留 <input type="number" min="15" max="1440" step="1" data-stay-id="${esc(p.id)}" value="${entry.stayMin}"> 分钟</label>
              <label class="itin-day-control">第 <select data-day-id-select="${esc(p.id)}">${Array.from({ length: Math.max(parseTripDays(), day) }, (_, i) => `<option value="${i + 1}" ${i + 1 === day ? 'selected' : ''}>${i + 1}</option>`).join('')}</select> 天</label>
              <label class="itin-note-control"><input type="text" maxlength="120" data-note-id="${esc(p.id)}" value="${esc(entry.note)}" placeholder="添加备注" aria-label="当天备注"></label>
              ${entry.locked || entry.fixedDay ? `<button type="button" data-unlock="${esc(p.id)}" class="text-btn">${entry.locked ? '时间' : ''}${entry.fixedDay ? '日期' : ''}已锁定 · 解锁</button>` : ''}
            </span>
            ${visitSummary(entry)}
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
        <div class="itinerary-day-head"><div><strong style="--day-color:${dayColor}">第 ${day} 天 ${dateFor(day)}</strong><small>${metrics.startTime}–${metrics.endTime} · ${entries.length ? entries.length + ' 站' : '返程'} · ${money(metrics.cost)}</small></div><span class="day-stats">${metrics.distanceKm} km · 在途 ${formatDuration(metrics.travelMin)} · 游玩 ${formatDuration(metrics.stayMin)}</span></div>
        <div class="day-capacity ${metrics.over ? 'is-over' : ''}"><span>总计 ${formatDuration(metrics.totalMin)} / 可用 ${formatDuration(metrics.availableMin)}</span>${metrics.outOfRange ? '<b>超出行程天数</b>' : metrics.conflict ? '<b>时间冲突</b>' : metrics.over ? '<b>超时或跨日</b>' : '<b>时间可行</b>'}</div>
        <div class="itinerary-day-items">${items || `<p>${modeNames[state.settings.returnMode]}返回 ${esc(placeById(state.tripEnd)?.name)}</p>`}</div>
        ${overnight && !entries.some(e => e.sleep) ? `<div class="day-overnight"><span>⌂</span><div><strong>建议在 ${esc(overnight.name)} 附近住宿</strong><small>${esc(overnight.overnightNote || '减少当天往返，方便第二天继续行程。')}</small></div></div>` : ''}
      </section>`;
    }).join('');
    dom.itineraryList.innerHTML = dayHtml;
    applyDayFocus();
    if (state.routeGenerated) {
      const path = itineraryPath();
      const stats = summarizePath(path);
      dom.itineraryRouteLine.innerHTML = path.map((p) => `<span>${esc(p.name)}</span>`).join('<i>→</i>');
      dom.itineraryRouteLine.hidden = false;
      const overnightHtml = plannedOvernights.length
        ? `<div class="overnight-plan"><strong>建议过夜点</strong><div>${plannedOvernights.map((item) => `<span><b>${esc(item.place.name)}</b><small>${esc(item.note)}</small></span>`).join('')}</div><p>这是根据景点资料给出的周边住宿建议，不代表具体酒店或实时房态。优先在景点附近住宿，减少当天往返。</p></div>`
        : '';
      const dayMetricsHtml = days.map((day) => {
        const metrics = dayMetrics(day, planByDay.get(day) || []);
        return `<span>第${day}天 ${metrics.distanceKm} km · ${formatDuration(metrics.totalMin)}${metrics.over ? ' · 超时' : ''}</span>`;
      }).join('');
      dom.itinerarySummary.innerHTML = `<div class="summary-stats">
          <div><strong>${stats.km} km</strong><span>里程估算</span></div>
          <div><strong>${stats.hours} 小时</strong><span>在途估算</span></div>
          <div><strong>${selected.length} 站</strong><span>自选景点</span></div>
        </div>
        <div class="day-summary">${dayMetricsHtml}</div>
        <p>${travelLabel()}。非驾车路段按直线估算，可手填耗时。请复核实际班次、路况和开放时间。</p>${overnightHtml}`;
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
    if (ui.sidebarCollapsed) setSidebarCollapsed(false);
    closePlaceDetail();
    if (!dom.itineraryDialog.open) dom.itineraryDialog.show();
    setMode('plan');
  }

  function toggleItinerary(id) {
    const p = placeById(id);
    if (!p) return;
    if (p.hidden) {
      toast('请先恢复显示这个地点，再加入我的行程');
      return;
    }
    const entry = planEntryFor(id);
    if (entry) state.itineraryPlan = state.itineraryPlan.filter(item => item !== entry);
    else {
      const next = itineraryPlanEntry(id, state.itineraryPlan.length, new Map(state.places.map(p => [p.id, p])));
      next.day = state.itineraryPlan.at(-1)?.day || 1;
      state.itineraryPlan.push(next);
    }
    if (!state.itinerary.length) ui.selectedOnly = false;
    if (state.routeGenerated && !state.itinerary.length) {
      state.routeGenerated = false;
      plannedRoutePath = null;
      plannedRouteGroups = [];
      plannedOvernights = [];
      customRouteRequestId += 1;
      customRouteStatus = 'idle';
      restoreDefaultRoutesIfAutoHidden();
    }
    saveState();
    renderAll();
    refreshToggleButtons();
    updateTripBar();
    if (dom.itineraryDialog.open) renderItineraryDialog();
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
      state.itineraryPlan = state.itineraryPlan.filter((entry) => entry.placeId !== id);
      if (!state.itinerary.length) {
        ui.selectedOnly = false;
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
    const first = !state.routeGenerated;
    const assign = first && !state.itineraryPlan.some(e => e.fixedDay);
    if (!state.settings.preserveOrder) {
      const optimized = buildRoutePlan(state.itinerary, state.tripStart, state.tripEnd, false).orderedIds;
      const rank = new Map(optimized.map((id, i) => [id, i]));
      const free = state.itineraryPlan.filter(e => !e.pinned)
        .sort((a, b) => (assign ? 0 : a.day - b.day) || rank.get(a.placeId) - rank.get(b.placeId));
      let i = 0;
      state.itineraryPlan = state.itineraryPlan.map(e => e.pinned ? e : free[i++]);
    }
    if (assign) autoAssignItineraryDays();
    state.routeGenerated = true;
    customRouteRequestId += 1;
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
    setMode('explore');
    closePlaceDetail();
    renderAll({ fit: false });
    renderCustomRoute();
    updateTripBar();
    const path = itineraryPath();
    if (path.length) fitPlaces(path, { maxZoom: 10 });
    loadItineraryRoad(path, assign);
    toast(`已生成 ${state.itinerary.length} 站行程`);
  }

  function clearItinerary() {
    if (!state.itinerary.length) return;
    if (!window.confirm('确定清空自选行程吗？只会清空行程勾选，不会删除地点。')) return;
    state.itineraryPlan = [];
    ui.selectedOnly = false;
    state.routeGenerated = false;
    plannedRoutePath = null;
    plannedRouteGroups = [];
    plannedOvernights = [];
    customRouteRequestId += 1;
    customRouteStatus = 'idle';
    restoreDefaultRoutesIfAutoHidden();
    saveState();
    renderAll({ fit: false });
    renderCustomRoute();
    updateTripBar();
    if (dom.itineraryDialog.open) renderItineraryDialog();
  }

  function commitOrder() {
    saveState();
    renderItineraryDialog();
    renderAll();
    if (state.routeGenerated) loadItineraryRoad(itineraryPath());
  }

  function moveItineraryItem(id, delta) {
    const i = state.itinerary.indexOf(id);
    const j = i + delta;
    const list = state.itineraryPlan;
    if (i < 0 || !list[j]) return;
    const a = list[i], b = list[j];
    if (a.day !== b.day) {
      [a.day, b.day] = [b.day, a.day];
      a.fixedDay = b.fixedDay = true;
    }
    [list[i], list[j]] = [b, a];
    commitOrder();
  }

  function moveItineraryItemToDay(id, day, beforeId = '') {
    const entry = planEntryFor(id);
    if (!entry || id === beforeId) return;
    entry.day = Math.min(parseTripDays(), Math.max(1, Math.round(Number(day) || 1)));
    entry.fixedDay = true;
    const list = state.itineraryPlan.filter(item => item !== entry);
    const next = list.findIndex(e => e.day > entry.day || (e.day === entry.day && e.placeId === beforeId));
    list.splice(next < 0 ? list.length : next, 0, entry);
    state.itineraryPlan = list;
    commitOrder();
  }

  function updateItineraryField(id, field, value) {
    const entry = planEntryFor(id);
    if (!entry) return;
    if (field === 'stayMin') {
      entry.manualStay = Boolean(value);
      entry.stayMin = Math.max(15, Math.min(1440, Math.round(Number(value) || plannerDefaultStay(placeById(id)))));
    } else if (field === 'startTime') {
      entry.locked = Boolean(value);
      if (entry.locked) entry.startTime = minutesToTime(timeToMinutes(value));
    } else entry.note = String(value || '').trim().slice(0, 240);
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
    state.itineraryPlan = normalizeItineraryPlan(state.itinerary, state.itineraryPlan, state.places);
    if (state.tripStart && (!ids.has(state.tripStart) || placeById(state.tripStart)?.hidden)) state.tripStart = '';
    if (state.tripEnd && (!ids.has(state.tripEnd) || placeById(state.tripEnd)?.hidden)) state.tripEnd = '';
    if (!state.itinerary.length) {
      ui.selectedOnly = false;
      state.routeGenerated = false;
      plannedRoutePath = null;
      plannedRouteGroups = [];
      plannedOvernights = [];
      customRouteRequestId += 1;
      customRouteStatus = 'idle';
      restoreDefaultRoutesIfAutoHidden();
    }
  }
