// The full-size preview belongs to the inspector. Gallery cards have a 72px image row.
async function gallerySource(result, current) {
  const source = result?.image;
  if ((!source && !result?.png) || !result.width || !result.height) {
    return source;
  }
  const ratio = Math.min(1, 320 / result.width, 144 / result.height);
  if (ratio >= 1) {
    return source;
  }
  const width = Math.max(1, Math.round(result.width * ratio));
  const height = Math.max(1, Math.round(result.height * ratio));
  try {
    const bytes = result.png ?? Uint8Array.fromBase64(source.slice(source.indexOf(',') + 1));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }), {
      resizeWidth: width,
      resizeHeight: height,
      resizeQuality: 'high',
    });
    try {
      // A raw PNG may finish decoding after its listing has retired.
      // Shared resizes belong to the reader and can still serve another card.
      if (current && !current()) {
        return null;
      }
      const surface = document.createElement('canvas');
      surface.width = width;
      surface.height = height;
      surface.setAttribute('aria-hidden', 'true');
      surface.getContext('bitmaprenderer').transferFromImageBitmap(bitmap);
      return surface;
    } finally {
      bitmap.close();
    }
  } catch {
    return source ?? 'data:image/png;base64,' + result.png.toBase64();
  }
}

// The two most recent sizes are bounded by the gallery's two workers.
// References held by outstanding reads survive a listing reset.
function thumbnailReader(call) {
  const recent = [];
  function release(entry) {
    if (entry && --entry.owners === 0) {
      entry.ready.then(
        (surface) => {
          if (surface instanceof HTMLCanvasElement) {
            surface.width = surface.height = 0;
          }
        },
        () => {},
      );
    }
  }
  function reset() {
    for (const entry of recent.splice(0)) {
      release(entry);
    }
  }
  async function read(name, current) {
    const offered = recent.slice();
    for (const snapshot of offered) {
      snapshot.owners++;
    }
    let entry;
    try {
      const result = await call('thumbnail', {
        name,
        known: offered[0]?.key,
        previous: offered[1]?.key,
      });
      if (!current()) {
        return null;
      }
      if (!result?.key) {
        return result?.layers ? window.pickerArt(result.layers, current) : gallerySource(result, current);
      }
      const matches = (candidate) => candidate.key === result.key;
      const hit = recent.findIndex(matches);
      if (hit >= 0) {
        entry = recent.splice(hit, 1)[0];
        recent.unshift(entry);
      } else if (result.shared) {
        entry = offered.find(matches);
        if (!entry) {
          return null;
        }
      } else {
        if (!result.png && !result.image) {
          return null;
        }
        entry = { key: result.key, ready: gallerySource(result), owners: 1 };
        recent.unshift(entry);
        if (recent.length > 2) {
          release(recent.pop());
        }
      }
      entry.owners++;
      const source = await entry.ready;
      if (!current()) {
        return null;
      }
      if (!(source instanceof HTMLCanvasElement)) {
        const index = recent.indexOf(entry);
        if (index >= 0) {
          release(recent.splice(index, 1)[0]);
        }
        return source;
      }
      const card = source.cloneNode(false);
      card.getContext('2d').drawImage(source, 0, 0);
      return card;
    } finally {
      release(entry);
      for (const snapshot of offered) {
        release(snapshot);
      }
    }
  }
  return { read, reset };
}

// The card owns its display copy. Shared resize sources have a separate lifetime.
function releaseCard(card) {
  if (card instanceof HTMLCanvasElement) {
    card.width = card.height = 0;
  } else if (card) {
    card.removeAttribute('src');
  }
  card?.remove();
}

window.pickerViews = (entries, call) => {
  const thumbnails = thumbnailReader(call);
  let running = 0;
  const queue = new Set();
  const pending = new Set();
  const visible = new Set();
  const pump = async () => {
    if (running >= 2) {
      return;
    }
    running++;
    try {
      while (queue.size) {
        const button = queue.values().next().value;
        queue.delete(button);
        if (!button.isConnected || !visible.has(button) || button.querySelector('img,canvas')) {
          continue;
        }
        try {
          pending.add(button);
          const src = await thumbnails.read(
            button.title,
            () => button.isConnected && visible.has(button),
          );
          if (!src || !button.isConnected || !visible.has(button) || button.querySelector('img,canvas')) {
            if (src instanceof HTMLCanvasElement) {
              releaseCard(src);
            }
            continue;
          }
          if (src instanceof HTMLCanvasElement) {
            button.prepend(src);
            continue;
          }
          const image = new Image();
          image.alt = '';
          image.src = src;
          image.decoding = 'async';
          button.prepend(image);
        } catch {
          continue;
        } finally {
          pending.delete(button);
        }
      }
    } finally {
      running--;
    }
  };
  const observer = new IntersectionObserver(
    (events) => {
      for (const item of events) {
        if (!item.target.isConnected || !item.isIntersecting) {
          visible.delete(item.target);
          queue.delete(item.target);
          releaseCard(item.target.querySelector('img,canvas'));
          continue;
        }
        visible.add(item.target);
        if (!pending.has(item.target)) {
          queue.add(item.target);
        }
        pump();
      }
    },
    { root: entries },
  );
  function reset() {
    observer.disconnect();
    observer.takeRecords();
    thumbnails.reset();
    visible.clear();
    queue.clear();
    entries.querySelectorAll('img,canvas').forEach(releaseCard);
  }
  return {
    reset,
    display(button, dir) {
      const name = button.title.toLowerCase();
      const type = dir
        ? 'Folder'
        : name.endsWith('.assembly.json')
          ? 'Assembly'
          : name.endsWith('.shipwright.json')
            ? 'Project'
            : name.split('.').pop().toUpperCase();
      if (entries.dataset.mode === 'details') {
        const badge = document.createElement('span');
        badge.textContent = type;
        button.prepend(badge);
      }
      if (entries.dataset.mode === 'gallery' && !dir) {
        button.setAttribute('aria-label', button.title);
        if (type === 'Project' || type === 'Assembly') {
          button.textContent = button.title.slice(
            0,
            -(type === 'Project' ? '.shipwright.json' : '.assembly.json').length,
          );
          const label = document.createElement('small');
          label.textContent = type;
          button.append(label);
        }
        observer.observe(button);
      }
    },
  };
};
