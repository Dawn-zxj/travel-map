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
    </div>${images.length > 1 ? `<span class="photo-count">${images.length} 张 · 左右滑动</span>` : ''}</div>` : `<div class="photo-placeholder"><span>${meta.glyph}</span><small>还没有图片<br>可在编辑中添加照片</small></div>`;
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
        ${conditionsHtml(p)}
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
