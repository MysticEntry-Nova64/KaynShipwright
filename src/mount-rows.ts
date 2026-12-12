import type { Project } from './core';

// Reuse rows only while the ordered IDs still match. No model objects retained.
export function mountRows(list: HTMLElement, select: (id:string)=>void) {
  let rows: HTMLButtonElement[] = [];
  list.addEventListener('keydown', e => {
    if (!(e.target instanceof HTMLButtonElement) || !['ArrowUp','ArrowDown'].includes(e.key)) return;
    const visible = rows.filter(row => !row.hidden);
    const next = visible.indexOf(e.target) + (e.key === 'ArrowUp' ? -1 : 1);
    e.preventDefault();
    visible[next]?.focus();
  });
  return (slots: Project['hull']['weaponSlots'], selected:string) => {
    if (rows.length !== slots.length || slots.some((s,i)=>s.id !== rows[i].dataset.mountId)) {
      const focused = rows.find(row=>row===document.activeElement)?.dataset.mountId;
      rows = slots.map(({id})=>{
        const row = document.createElement('button');
        row.type='button';
        row.dataset.mountId=id;
        row.append(id,document.createElement('small'));
        row.onclick=()=>select(id);
        return row;
      });
      list.replaceChildren(...rows);
      if (focused !== undefined) (rows.find(row=>row.dataset.mountId===focused) ??
        document.getElementById('mountSearch'))?.focus();
    }
    slots.forEach(({id,size,type},i)=>{
      const row=rows[i], detail=row.lastElementChild!, label=size+' · '+type;
      if (detail.textContent!==label) detail.textContent=label;
      row.classList.toggle('active',id===selected);
      if(row.ariaPressed!==String(id===selected)) row.ariaPressed=String(id===selected);
    });
  };
}
