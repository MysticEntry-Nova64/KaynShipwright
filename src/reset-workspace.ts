export function installReset(restoreView: () => boolean) {
  const button = document.getElementById('resetWorkspace') as HTMLButtonElement;
  const dialog = document.getElementById('resetDialog') as HTMLDialogElement;
  const cancel = document.getElementById('resetCancel') as HTMLButtonElement;
  const apply = document.getElementById('resetApply') as HTMLButtonElement;
  const notice = document.getElementById('resetNotice')!;
  const message = document.getElementById('resetResult')!;
  let timer: number | undefined;
  function notify(text: string, warning: boolean) {
    clearTimeout(timer);
    message.textContent = text;
    notice.hidden = false;
    notice.toggleAttribute('data-warning', warning);
    if (!warning) {
      timer = window.setTimeout(() => {
        notice.hidden = true;
      }, 5500);
    }
  }
  document.getElementById('resetDismiss')!.onclick = () => {
    notice.hidden = true;
    button.focus();
  };
  button.onclick = () => {
    if (document.querySelector('dialog[open]')) {
      return;
    }
    notice.hidden = true;
    dialog.showModal();
    cancel.focus();
  };
  cancel.onclick = () => dialog.close();
  dialog.oncancel = (e) => {
    if (apply.disabled) {
      e.preventDefault();
    }
  };
  apply.onclick = async () => {
    if (apply.disabled) {
      return;
    }
    cancel.disabled = apply.disabled = true;
    const problems: string[] = [];
    try {
      const result = await window.desktop?.resetWindow();
      if (!result) {
        problems.push('Window size could not be restored.');
      }
    } catch {
      problems.push('Window size could not be restored.');
    }
    try {
      if (!restoreView()) {
        problems.push('Panel preferences could not be saved.');
      }
    } catch {
      problems.push('The view could not be restored.');
    }
    cancel.disabled = apply.disabled = false;
    dialog.close();
    notify(
      problems.join(' ') || 'Workspace reset. Window centered and both panels restored.',
      !!problems.length,
    );
  };
}
