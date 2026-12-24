// Reuse vector commands, preserving separate strokes where lines cross.
function gridPaths(width: number, height: number) {
  const paths: Path2D[] = [];
  for (let offset = 0; offset < Math.max(width, height) / 2; offset += 30) {
    const path = new Path2D();
    for (const sign of [-1, 1]) {
      path.moveTo(width / 2 + offset * sign, 0);
      path.lineTo(width / 2 + offset * sign, height);
      path.moveTo(0, height / 2 + offset * sign);
      path.lineTo(width, height / 2 + offset * sign);
    }
    paths.push(path);
  }
  return paths;
}

export function assemblyGrid() {
  let surface: { width: number; height: number; paths: Path2D[] } | undefined;
  return {
    reset() {
      surface = undefined;
    },
    paint(context: CanvasRenderingContext2D, width: number, height: number) {
      if (surface?.width !== width || surface.height !== height) {
        surface = { width, height, paths: gridPaths(width, height) };
      }
      context.clearRect(0, 0, width, height);
      context.strokeStyle = '#25394c';
      context.lineWidth = 1;
      for (const path of surface.paths) {
        context.stroke(path);
      }
    },
  };
}
