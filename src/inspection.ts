import { toScreen, type Project } from './core';
type Edge = { a: number; b: number; cross: boolean };
type Slot = { number: number; at: [number, number] };
type Check = {
  issues: string[];
  warnings: string[];
  duplicates: { id: string; slots: Slot[] }[];
  edges: Edge[];
};
type Row = {
  field: string;
  before: string;
  after: string;
  changed: boolean;
  group: string;
  key: string;
};
type Comparison = {
  name: string;
  id: string;
  image: string;
  file: string;
  sprite: string;
  skinSprite: string;
  rows: Row[];
  notes: string[];
};
export type Detail = {
  image: string;
  raw: string;
  inspection?: Check;
  comparison?: Comparison;
  problem?: string;
};
function node(parent: HTMLElement, tag: string, text = '', cls = '') {
  const e = document.createElement(tag);
  e.className = cls;
  e.textContent = text;
  parent.append(e);
  return e;
}
function diagram(parent: HTMLElement, h: Project['hull'], image: string, report: Check) {
  const canvas = document.createElement('canvas');
  canvas.width = 560;
  canvas.height = 520;
  canvas.setAttribute(
    'aria-label',
    'Amber markers show the locations listed in the compatibility report.',
  );
  parent.append(canvas);
  const c = canvas.getContext('2d')!,
    img = new Image();
  const scale = Math.min(490 / h.width, 450 / h.height);
  if (!Number.isFinite(scale) || scale <= 0) {
    return;
  }
  const x = (560 - h.width * scale) / 2,
    y = (520 - h.height * scale) / 2;
  function point(at: [number, number]): [number, number] {
    const [u, v] = toScreen({ hull: h }, at);
    return [x + u * scale, y + v * scale];
  }
  function draw() {
    c.clearRect(0, 0, 560, 520);
    c.imageSmoothingEnabled = false;
    if (img.naturalWidth) {
      c.drawImage(img, x, y, h.width * scale, h.height * scale);
    }
    const bounds = h.bounds || [],
      pts: [number, number][] = [];
    for (let i = 0; i < bounds.length; i += 2) {
      pts.push(point([bounds[i], bounds[i + 1]]));
    }
    if (report.edges.length) {
      c.strokeStyle = '#8de4d6';
      c.lineWidth = 3;
      c.beginPath();
      for (const p of pts) {
        c.lineTo(...p);
      }
      c.closePath();
      c.stroke();
      const ids = new Set(report.edges.flatMap((e) => [e.a, e.b]));
      for (const i of ids) {
        const p = pts[i - 1];
        c.strokeStyle = '#ffba61';
        c.lineWidth = 7;
        c.beginPath();
        c.moveTo(...p);
        c.lineTo(...pts[i % pts.length]);
        c.stroke();
        c.beginPath();
        c.arc(...p, 13, 0, Math.PI * 2);
        c.lineWidth = 4;
        c.stroke();
      }
    }
    for (const item of report.duplicates) {
      for (const slot of item.slots) {
        if (!slot.at || slot.at.length !== 2) {
          continue;
        }
        const [u, v] = point(slot.at);
        c.strokeStyle = '#ffbe69';
        c.lineWidth = 5;
        c.beginPath();
        c.arc(u, v, 17, 0, Math.PI * 2);
        c.stroke();
        c.font = 'bold 24px Segoe UI';
        c.strokeStyle = '#071321';
        c.fillStyle = '#ffda91';
        c.strokeText(String(slot.number), u + 19, v - 10);
        c.fillText(String(slot.number), u + 19, v - 10);
      }
    }
  }
  img.onload = draw;
  if (image) {
    img.src = image;
  }
  draw();
}
function inspect(parent: HTMLElement, d: Detail, r: Check) {
  const parsed = JSON.parse(d.raw),
    h = parsed.hull ?? parsed;
  const status = r.issues.length
    ? 'Import blocked'
    : r.warnings.length
      ? 'Import with warnings'
      : 'Ready for layout import';
  const wrap = node(parent, 'div', '', 'icGrid');
  const pane = node(wrap, 'div', '', 'icMap');
  diagram(pane, h, d.image, r);
  const body = node(wrap, 'div');
  node(body, 'small', 'SHIPWRIGHT  /  LAYOUT CHECK');
  node(body, 'h2', h.hullName);
  node(body, 'code', h.hullId);
  node(body, 'h3', status, r.issues.length ? 'icBlock' : r.warnings.length ? 'gbWarning' : 'icOk');
  for (const g of r.duplicates) {
    node(body, 'strong', 'Repeated ID · ' + g.id);
    node(
      body,
      'p',
      'Slots ' +
        g.slots.map((s) => s.number).join(' and ') +
        ' share one ID. Shipwright cannot tell which slot a reference belongs to.',
    );
  }
  if (r.edges.length) {
    node(body, 'strong', 'Collision outline');
    node(
      body,
      'p',
      'The highlighted edges touch or cross. Shipwright requires a simple, closed outline.',
    );
    if (r.edges.length >= 100) {
      node(body, 'p', 'Showing the first 100 contacts.');
    }
    for (const e of r.edges) {
      node(
        body,
        'div',
        'Edges ' + e.a + ' and ' + e.b + ' · ' + (e.cross ? 'cross' : 'touch'),
        'icEdge',
      );
    }
  }
  for (const issue of r.issues) {
    if (
      !(r.duplicates.length && issue.startsWith('Mount IDs')) &&
      !(r.edges.length && issue.startsWith('bounds: edges'))
    ) {
      node(body, 'p', issue, 'gbWarning');
    }
  }
  for (const warning of r.warnings) {
    node(body, 'p', warning, 'gbWarning');
  }
  if (!r.issues.length && !r.warnings.length) {
    node(body, 'p', 'The hull, layout and sprite passed the editor’s import checks.');
  }
  node(
    parent,
    'p',
    r.issues.length
      ? 'You can still explore this hull and its variants. The game files remain unchanged.'
      : 'This check covers layout import only. It does not simulate the ship in combat.',
  );
  if (r.edges.length || r.duplicates.length) {
    node(
      parent,
      'p',
      'Numbers follow the source order, starting at 1. Use View data to inspect the original entries.',
    );
  }
}
function compare(parent: HTMLElement, d: Detail, a: Comparison) {
  const skin = JSON.parse(d.raw),
    pair = node(parent, 'div', '', 'icPair');
  for (const [role, title, id, src, file] of [
    ['BASE HULL', a.name, a.id, a.image, a.file],
    ['SKIN', skin.hullName || a.name, skin.skinHullId, d.image, a.skinSprite],
  ]) {
    const cell = node(pair, 'div', '', 'icCard');
    cell.title = file;
    if (src) {
      const img = document.createElement('img');
      img.alt = '';
      img.src = src;
      cell.append(img);
    }
    const info = node(cell, 'div');
    node(info, 'small', role);
    node(info, 'h2', title);
    node(info, 'code', id);
  }
  const tools = node(parent, 'div', '', 'icRow');
  node(tools, 'span', a.sprite === a.skinSprite ? 'Same sprite path' : 'Different sprite paths');
  const label = node(tools, 'label'),
    all = document.createElement('input');
  all.type = 'checkbox';
  label.append(all, ' Show unchanged');
  for (const n of a.notes) {
    node(parent, 'p', n, 'gbWarning');
  }
  const table = node(parent, 'table', '', 'icTable');
  table.setAttribute('aria-label', 'Base values and skin declarations');
  function render() {
    table.replaceChildren();
    const head = node(table, 'thead'),
      tr = node(head, 'tr');
    for (const title of ['Property', 'Base hull', 'Skin']) {
      node(tr, 'th', title);
    }
    const body = node(table, 'tbody');
    let count = 0;
    for (const group of ['Properties', 'Layout', 'Equipment', 'Other declarations']) {
      const entries = a.rows.filter((r) => r.group === group && (all.checked || r.changed));
      if (!entries.length) {
        continue;
      }
      const h = node(node(body, 'tr'), 'th', group, 'icGroup');
      h.setAttribute('colspan', '3');
      for (const r of entries) {
        count++;
        const line = node(body, 'tr', '', r.changed ? 'icChanged' : '');
        const key = node(line, 'th', r.field);
        key.title = r.key;
        key.setAttribute('scope', 'row');
        node(line, 'td', r.before);
        node(line, 'td', r.after);
      }
    }
    if (!count) {
      node(node(body, 'tr'), 'td', 'No property changes.').setAttribute('colspan', '3');
    }
  }
  all.onchange = render;
  render();
  node(
    parent,
    'p',
    'Values come from the base hull, ship_data.csv and skin declarations. A dash means no value was supplied. Multipliers and list operations are shown as written.',
  );
}
export function showInspection(parent: HTMLElement, d: Detail) {
  if (d.problem) {
    node(parent, 'p', d.problem, 'gbWarning');
  } else if (d.comparison) {
    compare(parent, d, d.comparison);
  } else if (d.inspection) {
    inspect(parent, d, d.inspection);
  } else {
    node(parent, 'p', 'Inspection unavailable. Refresh to try again.');
  }
}
