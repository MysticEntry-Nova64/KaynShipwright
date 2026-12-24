export function removeWhenClosed(dialog: HTMLDialogElement) {
  dialog.onclose = () => dialog.remove();
  dialog.oncancel = () => {
    queueMicrotask(() => {
      if (!dialog.open) {
        dialog.remove();
      }
    });
  };
}
