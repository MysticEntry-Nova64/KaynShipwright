import { fromRecord, type Ops } from './campaign';
export function pickCampaign(use: (name: string, stats: Ops) => void, copyValues = false) {
  const d = document.createElement('dialog');
  d.id = 'campaignPicker';
  d.setAttribute('aria-labelledby', 'cpTitle');
  d.innerHTML = `<small>SHIPDATA / GAME FILES</small><h2 id="cpTitle"></h2>
 <input type="search" aria-label="Find a hull" placeholder="Search ship name or ID">
 <p role="status">Reading hulls…</p><section></section>
 <footer><button>Cancel</button></footer>`;
  d.querySelector('h2')!.textContent = copyValues ? 'Copy campaign values' : 'Compare a hull';
  document.body.append(d);
  const input = d.querySelector('input')!,
    list = d.querySelector('section')!,
    msg = d.querySelector('p')!;
  d.querySelector('button')!.onclick = () => d.close();
  d.onclose = () => d.remove();
  d.showModal();
  input.focus();
  let ticket = 0;
  const api = window.desktop;
  if (!api) {
    msg.textContent = 'Game files unavailable.';
    return;
  }
  api
    .gameIndex()
    .then((index) => {
      if (!d.open) {
        return;
      }
      if (!index) {
        msg.textContent = 'Choose your installation in Browse game data first.';
        return;
      }
      const items = index.rows.filter(
        (r) => r.kind === 'hull' && !r.issues.length && r.fields.Class !== 'FIGHTER',
      );
      function render() {
        ticket++;
        list.replaceChildren();
        const rows = items.filter((r) =>
          (r.name + ' ' + r.id).toLowerCase().includes(input.value.toLowerCase().trim()),
        );
        msg.textContent = rows.length
          ? rows.length + ' hulls · Base values only. Excludes built-ins and variants.'
          : 'No matches. Try another name.';
        for (const r of rows) {
          const button = document.createElement('button');
          button.textContent =
            r.name + ' · ' + r.id + ' · ' + String(r.fields.Class).toLowerCase().replace('_', ' ');
          button.onclick = async () => {
            const key = ++ticket;
            try {
              const data = await api!.gameDetail(index!.serial, r.key);
              if (!d.open || ticket !== key) {
                return;
              }
              const stats = fromRecord(data.raw);
              d.close();
              use(r.name + ' · ' + r.id, stats);
            } catch (e) {
              if (d.open && key === ticket) {
                msg.textContent = String(e);
              }
            }
          };
          list.append(button);
        }
      }
      input.oninput = render;
      render();
    })
    .catch((e) => {
      if (d.open) {
        msg.textContent = String(e);
      }
    });
}
