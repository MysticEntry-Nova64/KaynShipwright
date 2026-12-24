import test from 'node:test';
import assert from 'node:assert/strict';
import { effectFrames } from '../src/effect-frames.ts';

test('damage animation shares one request, paces high refresh and skips missed frames', (t) => {
  let next: FrameRequestCallback | undefined;
  const previous = Object.getOwnPropertyDescriptors(globalThis);
  t.after(() => {
    for (const key of ['requestAnimationFrame', 'cancelAnimationFrame']) {
      if (previous[key]) {
        Object.defineProperty(globalThis, key, previous[key]);
      } else {
        Reflect.deleteProperty(globalThis, key);
      }
    }
  });
  globalThis.requestAnimationFrame = (callback) => {
    assert.equal(next, undefined);
    next = callback;
    return 0;
  };
  globalThis.cancelAnimationFrame = () => {
    next = undefined;
  };
  function step(time: number) {
    const callback = next;
    next = undefined;
    assert.ok(callback);
    callback(time);
  }
  for (const rate of [30, 60, 75, 120, 144, 240]) {
    let count = 0;
    const animation = effectFrames(() => {
      count++;
      animation.request();
    });
    animation.request();
    animation.request();
    for (let frame = 0; frame < rate; frame++) {
      step((1000 * frame) / rate);
    }
    assert.equal(count, Math.min(rate, 60));
    step(9000);
    step(9001);
    assert.equal(count, Math.min(rate, 60) + 1);
    animation.stop();
    assert.equal(next, undefined);
  }
});
