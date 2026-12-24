import type { Selection } from './geometry';
import type { Pick } from './marker-math';
// Weak document ownership. Never transfer armed tools, drags or DOM nodes.
type Owner = { session: { revision: number }; tool: string };
type Context = { revision: number; tool: string; selection: Selection | null; members: Pick[] };
export class TabContext {
  private states = new WeakMap<Owner, Context>();
  save(d: Owner, selection: Selection | null, members: Pick[]) {
    this.states.set(d, {
      revision: d.session.revision,
      tool: d.tool,
      selection,
      members: members.slice(),
    });
  }
  take(d: Owner) {
    const saved = this.states.get(d);
    this.states.delete(d);
    if (saved && saved.revision === d.session.revision && saved.tool === d.tool) {
      return saved;
    }

    return undefined;
  }
}
