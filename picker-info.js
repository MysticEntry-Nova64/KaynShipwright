window.pickerInfo = (call, render) => {
  let known = new Map(),
    sequence = 0;
  const sort = document.createElement('select');
  sort.id = 'sortFiles';
  sort.setAttribute('aria-label', 'Sort files');
  for (const [key, label] of [
    ['name', 'Name ↑'],
    ['reverse', 'Name ↓'],
    ['type', 'Type'],
    ['date', 'Newest first'],
    ['size', 'Largest first'],
  ]) {
    sort.add(new Option(label, key));
  }
  sort.onchange = () => render();
  const order = new Intl.Collator(undefined, { numeric: true });
  const type = (name) =>
    name.toLowerCase().match(/(?:shipwright\.json|assembly\.json|[^.]+)$/)?.[0] || '';
  return {
    sort,
    clear() {
      known = new Map();
      sequence++;
      sort.value = 'name';
    },
    async update(rows, entries) {
      const stamp = ++sequence,
        field = sort.value;
      const all = field === 'date' || field === 'size';
      const targets = all
        ? rows
        : entries.dataset.mode === 'details'
          ? Array.from(entries.querySelectorAll('.document'), (el) => [el.title, false])
          : [];
      const needed = targets
        .filter(([name, dir]) => !dir && !known.has(name))
        .map(([name]) => name);
      for (let i = 0; i < needed.length; i += 80) {
        const names = needed.slice(i, i + 80);
        const info = await call('metadata', names);
        if (sequence !== stamp || !entries.isConnected || !Array.isArray(info)) {
          return;
        }
        names.forEach((name, index) => known.set(name, info[index]));
      }
      if (all && needed.length) {
        render();
        return;
      }
      if (entries.dataset.mode === 'details') {
        for (const button of entries.querySelectorAll('.document')) {
          const info = known.get(button.title);
          let detail = button.querySelector('time');
          if (!detail) {
            detail = document.createElement('time');
            button.append(detail);
          }
          detail.textContent = info
            ? (info[0] < 1024 ? info[0] + ' B' : (info[0] / 1024).toFixed(1) + ' KiB') +
              '  ·  ' +
              new Date(info[1]).toLocaleString()
            : 'Details unavailable';
        }
      }
    },
    arrange(matches) {
      const field = sort.value;
      if (field === 'name') {
        return;
      }
      matches.sort(([a, ad], [b, bd]) => {
        if (ad !== bd) {
          return Number(bd) - Number(ad);
        }
        if (field === 'reverse') {
          return order.compare(b, a);
        }
        if (ad) {
          return 0;
        }
        if (field === 'type') {
          return order.compare(
            type('x.' + a.split('.').slice(1).join('.')),
            type('x.' + b.split('.').slice(1).join('.')),
          );
        }
        const index = field === 'size' ? 0 : 1;
        return (known.get(b)?.[index] ?? -1) - (known.get(a)?.[index] ?? -1);
      });
    },
  };
};
