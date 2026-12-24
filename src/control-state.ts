// The live control stays authoritative, including after a row is reused.
export function setHidden(control: HTMLElement, hidden: boolean) {
  if (control.hidden !== hidden) {
    control.hidden = hidden;
  }
}

export function setDisabled(control: HTMLButtonElement | HTMLSelectElement, disabled: boolean) {
  if (control.disabled !== disabled) {
    control.disabled = disabled;
  }
}
