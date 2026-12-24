export function recoveryIndicator(node: HTMLElement) {
  function display(text: string, failed = false) {
    if (node.textContent !== text) {
      node.textContent = text;
    }
    node.toggleAttribute('data-failed', failed);
  }
  return {
    pending() {
      // Keep failures visible until a successful write replaces them.
      if (!node.hasAttribute('data-failed')) {
        display('Recovery pending');
      }
    },
    ready() {
      display('Recovery up to date');
    },
    failed(reason: unknown) {
      display(
        String(reason).endsWith('Invalid workspace document.')
          ? 'Recovery failed — check each design for errors and correct them to retry.'
          : 'Recovery failed — save projects: ' + reason,
        true,
      );
    },
  };
}
