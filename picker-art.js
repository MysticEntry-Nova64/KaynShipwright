window.pickerArt = async (layers, current = () => true) => {
  const canvas = document.createElement('canvas');
  canvas.width = 360;
  canvas.height = 300;
  try {
    const ctx = canvas.getContext('2d');
    const radius = Math.max(
      ...layers.map(
        (l) =>
          Math.hypot(l.x, l.y) +
          Math.hypot(Math.max(l.cx, l.width - l.cx), Math.max(l.cy, l.height - l.cy)),
      ),
    );
    ctx.translate(180, 150);
    ctx.scale(148 / radius, 148 / radius);
    for (const layer of layers) {
      if (!current()) {
        return null;
      }
      const image = new Image();
      image.src = layer.src;
      await image.decode();
      if (!current()) {
        return null;
      }
      ctx.save();
      ctx.translate(layer.x, layer.y);
      ctx.rotate((layer.angle * Math.PI) / 180);
      ctx.drawImage(image, -layer.cx, layer.cy - layer.height, layer.width, layer.height);
      ctx.restore();
    }
    return canvas.toDataURL();
  } finally {
    canvas.width = canvas.height = 0;
  }
};
