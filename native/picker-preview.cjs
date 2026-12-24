const { boundedRead } = require('./file-io.cjs');
const prefix = 'data:image/png;base64,';
function png(bytes) {
  if (
    bytes.length < 33 ||
    bytes.toString('hex', 0, 8) !== '89504e470d0a1a0a' ||
    bytes.toString('ascii', 12, 16) !== 'IHDR'
  ) {
    throw Error('Invalid PNG header.');
  }
  const width = bytes.readUInt32BE(16),
    height = bytes.readUInt32BE(20);
  if (!width || !height || width > 8192 || height > 8192 || width * height > 4194304) {
    throw Error('Outside preview size limits.');
  }
  return { width, height, alpha: [4, 6].includes(bytes[25]) };
}
function sprite(project) {
  const source = project?.image;
  if (!source?.startsWith(prefix)) {
    return null;
  }
  const bytes = Buffer.from(source.slice(prefix.length), 'base64');
  const { width, height } = png(bytes);
  return { source, width, height, bytes };
}
// Reuse the bytes already validated by sprite(). Never send a pooled backing buffer.
function galleryImage(art, request) {
  const { width, height, bytes } = art;
  if (width <= 320 && height <= 144) {
    return { width, height, image: art.source };
  }
  const key = require('node:crypto').createHash('sha256').update(bytes).digest('hex');
  if (key === request.known || key === request.previous) {
    return { key, shared: true };
  }
  return { key, width, height, png: new Uint8Array(bytes) };
}
exports.preview = async (file, thumbnail = null, details = null) => {
  const bytes = await boundedRead(file, 6000000);
  if (!thumbnail && details && /\.shipwright\.json$/i.test(file)) {
    return details.read(file, bytes, () => describe(file, bytes, null));
  }
  return describe(file, bytes, thumbnail);
};
function describe(file, bytes, thumbnail) {
  if (/\.png$/i.test(file)) {
    const { width, height, alpha } = png(bytes);
    return {
      summary: [
        'PNG artwork',
        width + ' × ' + height + ' px',
        alpha ? 'Alpha channel' : 'No dedicated alpha channel',
        bytes.length + ' bytes',
      ].join('\n'),
      width,
      height,
      image: prefix + bytes.toString('base64'),
    };
  }
  if (/\.ship$/i.test(file)) {
    return require('./layout-review.cjs').reviewLayout(bytes);
  }
  if (/\.(variant|skin)$/i.test(file)) {
    const variant = file.toLowerCase().endsWith('.variant');
    const raw = bytes.toString('utf8');
    const data = require('./compat492.cjs').parseRecord(raw, variant ? 'variant' : 'skin');
    const items = variant
      ? [
          'Variant',
          data.displayName,
          data.variantId,
          'Hull · ' + (data.hullId || 'unknown'),
          (data.weaponGroups?.length ?? 0) + ' weapon groups',
          (data.wings?.length ?? 0) + ' wings',
          (data.hullMods?.length ?? 0) + ' hull mods',
        ]
      : [
          'Skin',
          data.hullName,
          data.skinHullId,
          'Base · ' + (data.baseHullId || 'unknown'),
          data.spriteName,
        ];
    return {
      blocked: true,
      summary:
        items.filter(Boolean).join('\n') + '\nRead only · Inspect related files in ShipData.',
    };
  }
  const model = require('./ship-format.cjs').parseShip(bytes.toString('utf8'));
  const base = model.base || model,
    hull = base.hull || base;
  const art = sprite(base);
  if (thumbnail && art && !model.base) {
    return galleryImage(art, thumbnail);
  }
  const summary = [
    model.base ? 'Assembly · ' + model.name : hull.hullName || model.name,
    hull.hullSize,
    hull.hullId,
    art && art.width + ' × ' + art.height + ' px',
    hull.weaponSlots && hull.weaponSlots.length + ' mounts',
    hull.engineSlots && hull.engineSlots.length + ' engines',
    model.parts && model.parts.length + ' sections',
  ]
    .filter(Boolean)
    .join('\n');
  if (model.base && art && Array.isArray(model.parts)) {
    let remaining = 8388608;
    const layers = [];
    for (const part of [{ x: 0, y: 0, project: base }, ...model.parts.slice(0, 24)]) {
      const texture = sprite(part.project),
        { width, height, center } = part.project.hull;
      if (
        !texture ||
        (remaining -= texture.width * texture.height) < 0 ||
        ![width, height, center?.[0], center?.[1], part.x, part.y, part.angle ?? 0].every(
          Number.isFinite,
        ) ||
        width <= 0 ||
        height <= 0
      ) {
        break;
      }
      layers.push({
        src: texture.source,
        width,
        height,
        cx: center[0],
        cy: center[1],
        x: part.x,
        y: -part.y,
        angle: part.angle ?? 0,
      });
    }
    if (layers.length === model.parts.length + 1) {
      return { assembly: true, summary, layers };
    }
    return { assembly: true, summary: summary + '\nBase artwork only', image: art.source };
  }
  return {
    summary: summary || 'No hull information',
    image: art?.source,
    width: art?.width,
    height: art?.height,
  };
}
