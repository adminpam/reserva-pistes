const keys = { clubs: 'rp-favorite-clubs-v1', filters: 'rp-finder-presets-v1' };

function read(key) {
    try {
        const value = JSON.parse(localStorage.getItem(key));
        return Array.isArray(value) ? value.filter(item => item && typeof item === 'object') : [];
    } catch {
        return [];
    }
}

function write(key, items, status) {
    try {
        localStorage.setItem(key, JSON.stringify(items));
        return true;
    } catch {
        status.textContent = 'Este navegador no permite guardar los cambios.';
        return false;
    }
}

function localClubUrl(value, id) {
    try {
        const url = new URL(value, location.href);
        if (url.origin === location.origin && url.pathname.endsWith('/clubs/' + id)) return url.href;
    } catch { /* Una entrada guardada puede haber quedado obsoleta. */ }
    return null;
}

function clubButton(panel) {
    const { clubId: id, clubName: name, clubUrl: url } = panel.dataset;
    const button = panel.querySelector('button');
    const status = panel.querySelector('[role=status]');
    function render() {
        const saved = read(keys.clubs).some(club => club.id === id);
        button.querySelector('[data-club-save-label]').textContent = saved ? 'Quitar de favoritos' : 'Guardar en favoritos';
        button.setAttribute('aria-pressed', String(saved));
    }
    button.addEventListener('click', () => {
        const clubs = read(keys.clubs);
        const saved = clubs.some(club => club.id === id);
        if (!saved && clubs.length >= 100) {
            status.textContent = 'Quita un favorito para guardar otro.';
            return;
        }
        const next = saved ? clubs.filter(club => club.id !== id) : [...clubs, { id, name, url }];
        if (write(keys.clubs, next, status)) {
            render();
            status.textContent = saved ? 'Club eliminado de favoritos.' : 'Club guardado en favoritos.';
        }
    });
    render();
    panel.hidden = false;
}

function optionsPanel(panel) {
    const finder = document.querySelector('[data-finder-form]');
    const form = panel.querySelector('[data-save-filters]');
    const status = panel.querySelector('[role=status]');
    const sports = [...finder.querySelectorAll('input[name="sports[]"]')];
    const fields = ['from_hour', 'to_hour', 'budget', 'kind'];
    const clubList = panel.querySelector('[data-club-list]');
    const filterList = panel.querySelector('[data-filter-list]');
    const element = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
    function action(text, label, handler, secondary = false) {
        const button = element('button', text);
        button.className = secondary ? 'rp-saved-remove' : 'btn btn-ghost';
        button.type = 'button';
        button.setAttribute('aria-label', label);
        button.addEventListener('click', handler);
        return button;
    }
    function remove(key, field, value, message) {
        if (write(key, read(key).filter(item => item[field] !== value), status)) {
            render();
            (key === keys.clubs ? clubList : filterList).querySelector('button')?.focus();
            status.textContent = message;
        }
    }
    function apply(preset) {
        const available = sports.filter(input => Array.isArray(preset.sports) && preset.sports.includes(input.value));
        if (available.length === 0) {
            status.textContent = 'Los deportes de este filtro ya no están disponibles.';
            return;
        }
        for (const input of sports) input.checked = available.includes(input);
        for (const key of fields) finder.elements.namedItem(key).value = preset[key];
        finder.elements.namedItem('date').focus();
        status.textContent = 'Filtro aplicado. Elige el día y busca.';
    }
    function empty(message) {
        const item = element('li', message);
        item.className = 'rp-saved-empty';
        return item;
    }
    function render() {
        clubList.replaceChildren();
        for (const club of read(keys.clubs)) {
            const url = localClubUrl(club.url, club.id);
            if (!/^\d+$/.test(club.id) || !url || typeof club.name !== 'string') continue;
            const item = element('li', '');
            item.className = 'rp-saved-list-row';
            const link = element('a', club.name);
            link.href = url;
            item.append(link, action('Quitar', 'Quitar ' + club.name, () => remove(keys.clubs, 'id', club.id, 'Club eliminado de favoritos.'), true));
            clubList.append(item);
        }
        if (!clubList.children.length) clubList.append(empty('Aún no tienes clubes favoritos.'));
        filterList.replaceChildren();
        for (const preset of read(keys.filters)) {
            if (typeof preset.label !== 'string') continue;
            const item = element('li', '');
            item.className = 'rp-saved-list-row';
            item.append(element('strong', preset.label), action('Aplicar', 'Aplicar ' + preset.label, () => apply(preset)),
                action('Borrar', 'Borrar ' + preset.label, () => remove(keys.filters, 'label', preset.label, 'Filtro borrado.'), true));
            filterList.append(item);
        }
        if (!filterList.children.length) filterList.append(empty('Aún no tienes filtros guardados.'));
    }
    form.addEventListener('submit', event => {
        event.preventDefault();
        const label = form.elements.namedItem('label').value.trim();
        const selectedSports = sports.filter(input => input.checked).map(input => input.value);
        const values = Object.fromEntries(fields.map(key => [key, finder.elements.namedItem(key).value]));
        if (!label) {
            status.textContent = 'Pon un nombre al filtro.';
            form.elements.namedItem('label').focus({preventScroll:true});
            return;
        }
        if (!selectedSports.length) {
            status.textContent = 'Marca al menos un deporte arriba y vuelve a guardar el filtro.';
            return;
        }
        const start = finder.elements.namedItem('from_hour');
        const end = finder.elements.namedItem('to_hour');
        if (!start.validity.valid || !end.validity.valid || Number(start.value) >= Number(end.value)) {
            status.textContent = 'La hora final debe ser posterior a la inicial.';
            end.focus({preventScroll:true});
            return;
        }
        const budget = finder.elements.namedItem('budget');
        if (!budget.validity.valid) {
            status.textContent = 'Introduce un presupuesto válido antes de guardar.';
            budget.focus({preventScroll:true});
            return;
        }
        const presets = read(keys.filters).filter(item => item.label !== label);
        if (presets.length >= 12) {
            status.textContent = 'Borra un filtro para guardar otro.';
            return;
        }
        if (write(keys.filters, [...presets, { ...values, label, sports: selectedSports }], status)) {
            render();
            status.textContent = 'Filtro guardado.';
        }
    });
    render();
    panel.hidden = false;
}

for (const panel of document.querySelectorAll('[data-saved-club]')) clubButton(panel);
for (const panel of document.querySelectorAll('[data-saved-options]')) optionsPanel(panel);
