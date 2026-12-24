import test from 'node:test';
import assert from 'node:assert/strict';
import { pickerInput } from '../src/picker-input.ts';

test('picker text matches File decoding for the selected byte range', async () => {
  for (const name of ['design.shipwright.json', 'layout.ship']) {
    const bytes = Uint8Array.of(9, 239, 187, 191, 226, 130, 172, 255, 7).subarray(1, 8);
    const input = pickerInput({ name, bytes });
    assert.equal(input.name, name);
    assert.equal(input.size, 7);
    assert.equal(await input.text(), await new File([bytes], name).text());
    assert.equal(input instanceof Blob, false);
  }
});
test('picker artwork retains binary data', async () => {
  const bytes = Uint8Array.of(0, 255, 80);
  const input = pickerInput({ name: 'asset.PNG', bytes });
  assert.ok(input instanceof File);
  assert.deepEqual(new Uint8Array(await input.arrayBuffer()), bytes);
});
