// The isolated picker already owns this byte range. Only artwork needs a Blob.
export function pickerInput({ name, bytes }: { name: string; bytes: Uint8Array<ArrayBuffer> }) {
  if (name.toLowerCase().endsWith('.png')) {
    return new File([bytes], name, { type: 'image/png' });
  }
  return {
    name,
    size: bytes.byteLength,
    text: async () => new TextDecoder().decode(bytes),
  };
}
