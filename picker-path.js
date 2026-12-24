window.pickerPath = (panel, navigate) => {
  const crumbs = panel.querySelector('#path'),
    address = panel.querySelector('#address');
  const edit = () => {
    address.value = crumbs.title;
    crumbs.hidden = true;
    address.hidden = false;
    address.focus();
    address.select();
  };
  const done = () => {
    address.hidden = true;
    crumbs.hidden = false;
  };
  panel.querySelector('#editPath').onclick = edit;
  panel.addEventListener('keydown', (event) => {
    if (event.ctrlKey && event.key.toLowerCase() === 'l') {
      event.preventDefault();
      edit();
    }
    if (event.altKey && event.key === 'ArrowUp') {
      event.preventDefault();
      navigate('up');
    }
  });
  address.onkeydown = (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      navigate('address', address.value.trim());
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      done();
      panel.querySelector('#query').focus();
    }
  };
  return (data) => {
    done();
    crumbs.title = data.folder;
    crumbs.replaceChildren();
    const limit = panel.clientWidth < 700 ? 2 : 4;
    for (const { label, target } of data.crumbs.slice(-limit)) {
      const button = document.createElement('button');
      button.title = target;
      button.textContent = label;
      button.onclick = () => navigate('address', target);
      crumbs.append(button);
    }
    while (crumbs.childElementCount > 1 && crumbs.scrollWidth > crumbs.clientWidth) {
      crumbs.firstChild.remove();
    }
  };
};
