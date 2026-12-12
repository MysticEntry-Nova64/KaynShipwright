import type { validate } from './core';

// Expand the visible world to the right while keeping the previous pixel scale.
// The same SVG transform drives drawing and inverse pointer hit testing.
export function anchoredBox(width:number, height:number, w:number, h:number, right:number) {
  if (!right || width <= right || !height) return {w,h,shift:0};
  const scale = Math.min((width-right)/w,height/h);
  return {w:width/scale, h:height/scale, shift:right/(2*scale)};
}

export function installInspector(finish:()=>void, redraw:()=>void) {
  const panel = document.getElementById('inspector')!;
  const toggle = document.getElementById('inspectorToggle') as HTMLButtonElement;
  const summary = document.getElementById('issueSummary')!;
  const layout = document.getElementById('layoutMode') as HTMLSelectElement;
  let right = 0;
  let counts = '';

  function expanded(open:boolean) {
    finish();
    right = open ? 0 : panel.offsetWidth;
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.title = open ? 'Hide inspector' : 'Show inspector';
    toggle.setAttribute('aria-label', toggle.title);
    redraw();
  }
  toggle.onclick = () => expanded(!!panel.hidden);
  layout.addEventListener('change', () => {
    if (layout.value !== 'focus' && panel.hidden) expanded(true);
  });

  function update({errors,warnings}:ReturnType<typeof validate>) {
    const next = [errors.length,warnings.length].join('/');
    if (next === counts) return;
    counts = next;
    const descriptions:string[] = [];
    function badge(id:string, count:number, noun:string) {
      const node = document.getElementById(id)!;
      node.hidden = !count;
      node.textContent = String(count);
      if (count) descriptions.push(count+' '+noun+(count===1?'':'s'));
    }
    badge('errorCount', errors.length, 'error');
    badge('warningCount', warnings.length, 'warning');
    summary.textContent = descriptions.join(', ') || 'Layout checks passed';
  }

  return {
    update,
    get right(){return right},
    center(){right=0},
    reveal(){
      if (panel.hidden) expanded(true);
      panel.focus();
    }
  };
}
