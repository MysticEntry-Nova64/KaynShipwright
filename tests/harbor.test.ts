import { test } from 'node:test';
import assert from 'node:assert/strict';
import { anchoredBox } from '../src/inspector.ts';
import { matches, routes } from '../src/action-map.ts';

test('Retraction keeps world coordinates fixed for wide and tall artwork', () => {
  for (const [width, height, right] of [
    [1080, 554, 270],
    [1440, 790, 274],
    [2560, 1190, 274],
  ]) {
    for (const [w, h] of [
      [316, 436],
      [920, 310],
      [113, 800],
      [123.25, 79.8],
    ]) {
      const oldScale = Math.min((width - right) / w, height / h);
      const box = anchoredBox(width, height, w, h, right);
      const scale = Math.min(width / box.w, height / box.h);
      for (const x of [-w / 2, 0, w / 3, w / 2]) {
        const before = (width - right) / 2 + x * oldScale;
        const after = width / 2 + (x - box.shift) * scale;
        assert.ok(Math.abs(before - after) < 1e-8);
      }
      assert.ok(Math.abs(h * scale - h * oldScale) < 1e-8);
    }
  }
});

test('Fit and zero-area startup use ordinary viewBox geometry', () => {
  for (const [width, height, right] of [
    [1440, 960, 0],
    [0, 960, 270],
    [1080, 0, 270],
  ]) {
    assert.deepEqual(anchoredBox(width, height, 315, 440, right), { w: 315, h: 440, shift: 0 });
  }
});

test('Find routes have distinct destinations and searchable aliases', () => {
  assert.equal(new Set(routes.map((item) => item.id)).size, routes.length);
  assert.equal(matches(' WARNINGS  checks ')[0].id, 'inspector');
  assert.equal(matches('folder')[0].id, 'starsectorImport');
  assert.deepEqual(
    matches('appearance').map((item) => item.id),
    ['settings'],
  );
});
test('Natural requests reach their specific control without taking an irreversible action', () => {
  for (const [text, id] of Object.entries({
    'change ship name': 'name',
    'make ship bigger': 'scale',
    'change image': 'spritePath',
    'hide grid': 'showGrid',
    'something is wrong': 'inspector',
    'start over': 'resetWorkspace',
    'ship folder': 'starsectorImport',
    'tool help & colors': 'helpAction',
  })) {
    assert.equal(matches(text)[0]?.id, id, text);
  }
});
