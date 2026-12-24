import type { DesktopAPI } from './desktop-api';

export function installStartup(desktop: DesktopAPI | undefined) {
  const dialog = document.getElementById('locationDialog') as HTMLDialogElement;
  const status = document.getElementById('locationStatus')!;
  const choose = document.getElementById('locationChoose') as HTMLButtonElement;
  const later = document.getElementById('locationLater') as HTMLButtonElement;
  const notice = document.getElementById('instanceNotice')!;
  const show = (message: string) => {
    notice.hidden = false;
    document.getElementById('instanceMessage')!.textContent = message;
  };
  document.getElementById('instanceDismiss')!.onclick = () => {
    notice.hidden = true;
  };
  desktop?.onAlreadyOpen(() => show('Shipwright is already open. Only one instance can run at a time.'));
  dialog.addEventListener('close', () => {
    // The close event is queued. A subsequent user action owns its new focus.
    const active = document.activeElement;
    if (
      active &&
      active !== document.body &&
      active !== document.documentElement &&
      !dialog.contains(active)
    ) {
      return;
    }
    if (!document.querySelector('dialog[open]')) {
      document.querySelector<HTMLElement>('#openMenu summary')?.focus();
    }
  });
  later.onclick = () => dialog.close();
  choose.onclick = async () => {
    choose.disabled = later.disabled = true;
    try {
      const result = await desktop!.chooseStarsectorLocation();
      if (result) {
        dialog.close();
      } else {
        status.textContent = 'No folder selected. Try again or choose Not now to continue editing.';
      }
    } catch (error) {
      status.textContent = String(error).replace(
        /^Error: Error invoking remote method '[^']+': (?:Error: )?/,
        '',
      );
    } finally {
      choose.disabled = later.disabled = false;
      if (dialog.open) {
        choose.focus();
      }
    }
  };
  if (desktop) {
    void desktop
      .starsectorLocation()
      .then((result) => {
        if (result.needsSelection) {
          status.textContent =
            result.warning ||
            'You can keep editing and choose the folder from Import from Starsector later. We’ll ask again at startup if we still can’t find it.';
          dialog.showModal();
        }
      })
      .catch((error) => {
        status.textContent = `Could not check the saved location: ${error}`;
        dialog.showModal();
      });
  }
}
