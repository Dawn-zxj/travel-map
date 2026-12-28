  function syncPrivacy() {
    const local = !!state.settings.offline;
    $('offline').checked = local;
    dom.btnRoad.disabled = dom.btnSat.disabled = local;
    if (local) {
      for (const task of [...pendingRoads, ...conditionRequests]) task.abort();
      setBase(hasOfflineBase() ? 'art' : 'blank');
    } else if (ui.base === 'blank') setBase('road');
  }

  function bindWorkspace() {
    syncPrivacy();
    function theme(dark) {
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
      $('theme').textContent = dark ? '☀' : '☾';
      $('theme').title = dark ? '切换浅色地图' : '切换深色地图';
      $('theme').setAttribute('aria-label', $('theme').title);
      $('theme').setAttribute('aria-pressed', String(dark));
    }
    let dark = false;
    try { dark = localStorage.getItem('travel-map-dark') === 'true'; } catch {}
    theme(dark);
    $('theme').onclick = () => {
      theme(dark = !dark);
      try { localStorage.setItem('travel-map-dark', String(dark)); } catch {}
    };
    $('fPhoto').onchange = processPhoto;
    $('photoRemove').onclick = () => {
      photoVersion++;
      dom.editForm.querySelector('[type=submit]').disabled = false;
      showPhoto('');
    };
    document.addEventListener('click', event => {
      const button = event.target.closest('[data-condition]');
      if (button) showConditions(button);
    });
    let active;
    function hover(card) {
      active?.classList.remove('pin-focus');
      const marker = markerMap.get(card?.dataset.placeId);
      active = marker && clusterLayer.getVisibleParent(marker)?.getElement();
      active?.classList.add('pin-focus');
    }
    for (const type of ['mouseover', 'focusin']) {
      dom.placeList.addEventListener(type, e => hover(e.target.closest('.place-card')));
    }
    for (const type of ['mouseleave', 'focusout']) dom.placeList.addEventListener(type, () => hover());
    window.addEventListener('beforeunload', e => {
      if (dom.saveStatus.classList.contains('warn')) { e.preventDefault(); e.returnValue = true; }
    });
  }
