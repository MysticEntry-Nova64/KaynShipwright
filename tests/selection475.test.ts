import { test } from 'node:test';
import assert from 'node:assert/strict';
import { takeSelectedFile } from '../src/file-selection.ts';
test('the picker releases its own selection while the caller can still read the file', async () => {
  const file = new File(['hull'], 'example.ship');
  const input = {
    files: [file],
    set value(text: string) {
      assert.equal(text, '');
      this.files.length = 0;
    },
  } as unknown as HTMLInputElement;
  const selected = takeSelectedFile(input);
  assert.equal(input.files?.length, 0);
  assert.equal(await selected?.text(), 'hull');
  assert.equal(takeSelectedFile(input), undefined);
});
