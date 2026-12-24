// JSON extensions remain opaque. Check only fields consumed by the editor.
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
export function projectEnvelope(
  value: unknown,
): value is { version: 1; image?: unknown; hull: Record<string, unknown> } {
  return record(value) && value.version === 1 && record(value.hull);
}
export function hullMetadataErrors(hull: Record<string, unknown>, errors: string[]) {
  if (typeof hull.hullName !== 'string') {
    errors.push('Expected a text hull name.');
  }
  const weapons = hull.builtInWeapons;
  if (
    weapons !== undefined &&
    (!record(weapons) || Object.values(weapons).some((id) => typeof id !== 'string'))
  ) {
    errors.push('Expected built-in weapon IDs keyed by mount ID.');
  }
}
