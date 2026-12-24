// Check the data reference on import and sprite changes, outside the marker loop.
// The image decoder remains responsible for verifying the PNG bytes.
export function pngReference(value: unknown): string {
  const prefix = 'data:image/png;base64,';
  if (typeof value !== 'string' || !value.startsWith(prefix)) {
    throw Error('A PNG sprite is required.');
  }
  const payload = value.slice(prefix.length).replace(/[\t\n\f\r ]/g, '');
  if (
    !/^[A-Za-z0-9+/]+={0,2}$/.test(payload) ||
    payload.length % 4 === 1 ||
    (payload.endsWith('=') && payload.length % 4 !== 0)
  ) {
    throw Error('Invalid PNG data reference.');
  }
  return prefix + payload;
}
