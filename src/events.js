  function bindEvents() {
    dom.searchInput.addEventListener('input', () => {
      ui.search = dom.searchInput.value.trim();
      closeSheet();
      renderAll();
    });
    dom.clearSearch.addEventListener('click', () => {
      dom.searchInput.value = '';
      ui.search = '';
      closeSheet();
      renderAll();
      dom.searchInput.focus();
    });
    dom.areaTabs.addEventListener('click', (event) => {
      const btn = event.target.closest('button[data-area]');
      if (!btn) return;
      ui.area = btn.dataset.area;
      closeSheet();
      renderAll({ fit: true });
    });
    dom.categoryChips.addEventListener('click', (event) => {
      const btn = event.target.closest('button[data-cat]');
      if (!btn) return;
      const cat = btn.dataset.cat;
      if (ui.categories.has(cat)) ui.categories.delete(cat);
      else ui.categories.add(cat);
      closeSheet();
      renderAll({ fit: true });
    });
    dom.clearFilters.addEventListener('click', resetFilters);
    dom.topOnly.addEventListener('change', () => {
      ui.topOnly = dom.topOnly.checked;
      closeSheet();
      renderAll({ fit: true });
    });
    dom.selectedOnly.addEventListener('change', () => {
      ui.selectedOnly = dom.selectedOnly.checked;
      closeSheet();
      renderAll({ fit: true });
    });
    dom.showHidden.addEventListener('change', () => {
      ui.showHidden = dom.showHidden.checked;
      closeSheet();
      renderAll({ fit: true });
    });
    dom.placeList.addEventListener('click', (event) => {
      const clear = event.target.closest('[data-clear-filters]');
      if (clear) {
        resetFilters();
        return;
      }
      if (event.target.closest('[data-toggle-id]') || event.target.closest('[data-hide-id]')) return;
      const card = event.target.closest('[data-place-id]');
      if (card) focusPlace(card.dataset.placeId);
    });
    dom.placeList.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      const card = event.target.closest('.place-card');
      if (!card || event.target.closest('button')) return;
      event.preventDefault();
      focusPlace(card.dataset.placeId);
    });
    dom.btnAdd.addEventListener('click', enterAddMode);
    dom.btnCancelAdd.addEventListener('click', exitAddMode);
    dom.btnEditMode.addEventListener('click', () => setEditMode(!ui.editMode));
    dom.btnSidebarToggle.addEventListener('click', () => setSidebarCollapsed(!ui.sidebarCollapsed));
    dom.btnHome.addEventListener('click', fitVisible);
    dom.btnArt.addEventListener('click', () => setBase('art'));
    dom.btnRoad.addEventListener('click', () => setBase('road'));
    dom.btnSat.addEventListener('click', () => setBase('sat'));
    window.addEventListener('offline', () => {
      if (hasOfflineBase() && ui.base !== 'art') {
        setBase('art');
        toast('网络已断开，已切换到离线底图');
      }
    });
    dom.btnRoutes.addEventListener('click', toggleRoutes);
    dom.btnReset.addEventListener('click', resetMap);
    dom.btnImport.addEventListener('click', () => {
      closeOtherDialogs(dom.importDialog);
      dom.importError.hidden = true;
      dom.importError.textContent = '';
      dom.importDialog.showModal();
    });
    dom.btnExport.addEventListener('click', () => {
      closeOtherDialogs(dom.exportDialog);
      dom.exportDialog.showModal();
    });
    dom.btnHelp.addEventListener('click', () => {
      closeOtherDialogs(dom.helpDialog);
      dom.helpDialog.showModal();
    });
    dom.tripBar.addEventListener('click', openItineraryDialog);
    document.addEventListener('click', (event) => {
      const hide = event.target.closest('[data-hide-id]');
      if (hide) {
        toggleHidden(hide.dataset.hideId);
        return;
      }
      const toggle = event.target.closest('[data-toggle-id]');
      if (toggle) {
        toggleItinerary(toggle.dataset.toggleId);
        return;
      }
      const edit = event.target.closest('[data-edit-id]');
      if (edit) openEditor(edit.dataset.editId);
    });
    dom.sheetClose.addEventListener('click', closeSheet);
    dom.sheetBackdrop.addEventListener('click', closeSheet);
    dom.placeDetailClose.addEventListener('click', closePlaceDetail);
    if (typeof mobileQuery.addEventListener === 'function') {
      mobileQuery.addEventListener('change', () => {
        closeSheet();
        map.closePopup();
        renderMarkers(getVisiblePlaces());
      });
    }
    dom.editForm.addEventListener('submit', submitEditor);
    dom.editCancel.addEventListener('click', () => dom.editDialog.close());
    dom.editClose.addEventListener('click', () => dom.editDialog.close());
    dom.editDialog.addEventListener('close', clearGeocoderResults);
    dom.editDelete.addEventListener('click', deleteEditingPlace);
    dom.fGeoSearch.addEventListener('click', searchGeocoder);
    dom.fGeoQuery.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        searchGeocoder();
      }
    });
    dom.geocoderResults.addEventListener('click', (event) => {
      const fill = event.target.closest('[data-geocoder-fill]');
      const add = event.target.closest('[data-geocoder-add]');
      const button = fill || add;
      if (!button) return;
      const result = geocoderResults[Number(button.dataset.geocoderFill ?? button.dataset.geocoderAdd)];
      applyGeocoderResult(result, Boolean(add));
    });
    dom.exportClose.addEventListener('click', () => dom.exportDialog.close());
    dom.exportDialog.addEventListener('click', (event) => {
      const card = event.target.closest('[data-export]');
      if (card) exportAs(card.dataset.export);
    });
    dom.importCancel.addEventListener('click', () => dom.importDialog.close());
    dom.importClose.addEventListener('click', () => dom.importDialog.close());
    dom.importSubmit.addEventListener('click', handleImport);
    dom.helpClose.addEventListener('click', () => dom.helpDialog.close());
    dom.helpStart?.addEventListener('click', () => dom.helpDialog.close());
    dom.itineraryClose.addEventListener('click', () => dom.itineraryDialog.close());
    dom.itineraryBrowse.addEventListener('click', () => { resetFilters(); dom.itineraryDialog.close(); });
    dom.itineraryGenerate.addEventListener('click', handleGenerateRoute);
    dom.itineraryAutoPlan.addEventListener('click', () => {
      autoAssignItineraryDays();
      saveState();
      renderAll();
      renderItineraryDialog();
      toast('已按每天可用时间重新安排行程');
    });
    dom.itineraryClear.addEventListener('click', clearItinerary);
    dom.itineraryList.addEventListener('click', (event) => {
      const target = event.target.closest('[data-journey]');
      if (target) return openJourney(target.dataset.journey);
      const visit = event.target.closest('[data-visit]');
      if (visit) return focusPlace(visit.dataset.visit);
      const unlock = event.target.closest('[data-unlock]');
      if (unlock) {
        Object.assign(planEntryFor(unlock.dataset.unlock), { locked: false, fixedDay: false });
        saveState();
        renderItineraryDialog();
        return;
      }
      const move = event.target.closest('[data-move-id]');
      if (move) {
        moveItineraryItem(move.dataset.moveId, Number(move.dataset.move));
        return;
      }
      const remove = event.target.closest('[data-remove-id]');
      if (remove) removeItineraryItem(remove.dataset.removeId);
    });
    dom.itineraryList.addEventListener('change', (event) => {
      const time = event.target.closest('[data-time-id]');
      if (time) {
        updateItineraryField(time.dataset.timeId, 'startTime', time.value);
        return;
      }
      const stay = event.target.closest('[data-stay-id]');
      if (stay) {
        updateItineraryField(stay.dataset.stayId, 'stayMin', stay.value);
        return;
      }
      const day = event.target.closest('[data-day-id-select]');
      if (day) moveItineraryItemToDay(day.dataset.dayIdSelect, day.value);
      const note = event.target.closest('[data-note-id]');
      if (note) updateItineraryField(note.dataset.noteId, 'note', note.value);
    });
    dom.itineraryList.addEventListener('dragstart', (event) => {
      const item = event.target.closest('.itinerary-item[data-place-id]');
      if (!item || !event.dataTransfer) return;
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', item.dataset.placeId);
      item.classList.add('dragging');
    });
    dom.itineraryList.addEventListener('dragend', (event) => {
      event.target.closest('.itinerary-item')?.classList.remove('dragging');
      dom.itineraryList.querySelectorAll('.drag-over').forEach((element) => element.classList.remove('drag-over'));
    });
    dom.itineraryList.addEventListener('dragover', (event) => {
      const day = event.target.closest('[data-day-drop]');
      if (!day) return;
      event.preventDefault();
      day.classList.add('drag-over');
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    });
    dom.itineraryList.addEventListener('dragleave', (event) => {
      const day = event.target.closest('[data-day-drop]');
      if (day && !day.contains(event.relatedTarget)) day.classList.remove('drag-over');
    });
    dom.itineraryList.addEventListener('drop', (event) => {
      const day = event.target.closest('[data-day-drop]');
      if (!day) return;
      event.preventDefault();
      day.classList.remove('drag-over');
      const id = event.dataTransfer?.getData('text/plain');
      if (id) moveItineraryItemToDay(id, day.dataset.dayDrop, event.target.closest('.itinerary-item')?.dataset.placeId);
    });
    for (const field of ['tripStart', 'tripEnd']) {
      dom[field].addEventListener('change', () => {
        state[field] = dom[field].value;
        commitOrder();
      });
    }
    for (const dialog of document.querySelectorAll('dialog:not(#itineraryDialog)')) {
      dialog.addEventListener('click', (event) => {
        if (event.target === dialog) dialog.close();
      });
    }
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !document.querySelector('dialog:modal')) {
        if (dom.itineraryDialog.open && dom.placeDetailPanel.hidden && dom.mobileSheet.hidden) dom.itineraryDialog.close();
        if (ui.addMode) exitAddMode();
        map.closePopup();
        closePlaceDetail();
        if (!dom.mobileSheet.hidden) closeSheet();
      }
    });
  }
