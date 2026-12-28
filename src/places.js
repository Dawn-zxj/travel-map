  function getVisiblePlaces() {
    const q = ui.search.trim().toLowerCase();
    return state.places.filter((p) => {
      if (p.hidden && !ui.showHidden) return false;
      if (ui.area !== '全部' && p.area !== ui.area) return false;
      if (!ui.categories.has(p.category)) return false;
      if (ui.topOnly && p.priority !== '首选') return false;
      if (ui.selectedOnly && !planEntryFor(p.id)) return false;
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
    $('geoLookup').hidden = !ui.search;
    if (!dom.placeDetailPanel.hidden) highlightCard(dom.placeDetailPanel.dataset.placeId);
    drawLabels();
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
