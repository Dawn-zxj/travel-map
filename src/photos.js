  let editedPhoto = '', photoVersion = 0;
  const validPhoto = data => typeof data === 'string' && data.length <= 205000 &&
    /^data:image\/(?:jpeg|png|webp);base64,[a-zA-Z0-9+/]+={0,2}$/.test(data);
  function showPhoto(data) {
    editedPhoto = validPhoto(data) ? data : '';
    $('photoPreview').hidden = $('photoRemove').hidden = !editedPhoto;
    if (editedPhoto) $('photoPreview').src = editedPhoto;
    else $('photoPreview').removeAttribute('src');
    $('photoInfo').textContent = editedPhoto
      ? `照片已压缩至约 ${Math.ceil(editedPhoto.length * .75 / 1024)} KB，将随备份和完整分享导出。`
      : '每站可添加一张 JPEG、PNG 或 WebP，浏览器会在本机压缩。';
  }

  function resetPhoto(place) {
    photoVersion++;
    $('fHours').value = place?.hours || '';
    $('fHoursUrl').value = place?.hoursUrl || '';
    $('fPhoto').value = '';
    dom.editForm.querySelector('[type=submit]').disabled = false;
    showPhoto(place?.photo);
  }

  async function processPhoto() {
    const file = $('fPhoto').files[0];
    if (!file) return;
    const version = ++photoVersion;
    const submit = dom.editForm.querySelector('[type=submit]');
    let bitmap;
    try {
      submit.disabled = true;
      $('photoInfo').textContent = '正在处理照片…';
      if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 20 * 1024 * 1024) throw Error();
      bitmap = await createImageBitmap(file);
      if (photoVersion !== version) return;
      const canvas = document.createElement('canvas');
      for (const size of [1000, 800, 600, 420]) {
        const scale = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const ctx = canvas.getContext('2d');
        ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const url = canvas.toDataURL('image/webp', .77);
        if (validPhoto(url)) return showPhoto(url);
      }
      throw Error();
    } catch {
      if (version === photoVersion) $('photoInfo').textContent = '无法处理图片，已保留原图。请用小于 20 MB 的 JPEG、PNG 或 WebP。';
    } finally {
      bitmap?.close();
      if (version === photoVersion) {
        $('fPhoto').value = '';
        submit.disabled = false;
      }
    }
  }
