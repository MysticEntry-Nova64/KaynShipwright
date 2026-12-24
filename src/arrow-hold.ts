// Browser autorepeat identifies a hold. Never group separate presses by elapsed time.
export class ArrowHold<T extends object> {
  private active?: { key: string; target: string; tip: T; distance: number };
  stop = () => {
    this.active = undefined;
  };
  release(key: string) {
    if (this.active?.key === key) {
      this.stop();
    }
  }
  move(
    key: string,
    repeat: boolean,
    target: string,
    distance: number,
    tip: () => T,
    apply: (replace?: T) => boolean,
  ) {
    const before = repeat ? this.active : undefined;
    this.stop();
    if (repeat && (!before || before.key !== key || before.target !== target || before.tip !== tip())) {
      return;
    }
    if (!apply(before?.tip)) {
      return;
    }
    const total = Number(((before?.distance ?? 0) + distance).toFixed(12));
    this.active = { key, target, tip: tip(), distance: total };
    return total;
  }
}
