/* Mejora progresiva: el formulario y las opciones funcionan sin mapa ni JS.
   Solo se muestran datos del servidor; nunca se interpretan nombres como HTML. */
export function normalizeFinderItems(payload, origin) {
    if (!Array.isArray(payload)) throw new Error('Opciones no válidas.');
    const base = new URL(origin), seen = new Set(), result = [];
    const text = (value, max = 180) => typeof value === 'string' ? value.trim().slice(0, max) : '';
    for (const raw of payload) {
        if (!raw || typeof raw.id !== 'string' || !/^(?:court-[1-9]\d*-\d{1,2}|match-[1-9]\d*)$/.test(raw.id) || seen.has(raw.id)) continue;
        if (!Number.isSafeInteger(raw.club_id) || raw.club_id < 1 || !text(raw.club_name)) continue;
        if (typeof raw.url !== 'string' || !raw.url.trim()) continue;
        let url;
        try { url = new URL(raw.url, base); } catch { continue; }
        if (!['http:', 'https:'].includes(url.protocol) || url.origin !== base.origin || url.username || url.password) continue;
        const coordinate = (value, max) => (typeof value === 'number' || typeof value === 'string' && value.trim() !== '') && Number.isFinite(Number(value)) && Math.abs(Number(value)) <= max ? Number(value) : null;
        let lat = coordinate(raw.lat, 90), lng = coordinate(raw.lng, 180);
        if (lat === null || lng === null) lat = lng = null;
        seen.add(raw.id);
        result.push({id:raw.id, clubId:String(raw.club_id), name:text(raw.club_name), lat, lng, url:url.href,
            sport:text(raw.sport_name, 70), time:text(raw.time_label, 40)});
    }
    return result;
}

export function groupFinderClubs(items) {
    const groups = new Map();
    for (const item of items) {
        if (!groups.has(item.clubId)) groups.set(item.clubId, {id:item.clubId, name:item.name, lat:item.lat, lng:item.lng, items:[]});
        const group = groups.get(item.clubId);
        if (group.lat === null && item.lat !== null) {group.lat = item.lat; group.lng = item.lng;}
        group.items.push(item);
    }
    return [...groups.values()];
}

export function createFinderPopup(group, doc = document) {
    const box = doc.createElement('div'), title = doc.createElement('h3'), count = doc.createElement('p'), link = doc.createElement('a');
    title.textContent = group.name;
    count.textContent = group.items.length === 1 ? '1 opción en este club' : `${group.items.length} opciones en este club`;
    link.textContent = 'Ver sus opciones';link.href = `#finder-result-${group.items[0].id}`;
    box.append(title, count, link);return box;
}

const mounted = new WeakMap();
export function mountMatchFinder(doc = document, env = globalThis) {
    const root = doc.querySelector('[data-match-finder]');
    if (!root) return null;
    if (mounted.has(root)) return mounted.get(root);
    const preset = root.querySelector('[data-finder-tomorrow]');
    const useTomorrow = () => {
        root.querySelector('#finder-date').value = preset.dataset.finderTomorrow;
        root.querySelector('#finder-from').value = '18';root.querySelector('#finder-to').value = '22';
        for (const id of ['#finder-date','#finder-from','#finder-to']) root.querySelector(id).dispatchEvent(new env.Event('change', {bubbles:true}));
    };
    if (preset) {preset.hidden = false;preset.addEventListener('click', useTomorrow);}
    let map = null, disposed = false;
    const listeners = [], markers = new Map();
    const wrap = root.querySelector('[data-finder-map-wrap]'), element = root.querySelector('#finder-map');
    const status = root.querySelector('[data-finder-map-status]');
    const initMap = () => {
        if (disposed || map || !element) return;
        let items;
        try {items = normalizeFinderItems(doc.getElementById('finder-data') ? JSON.parse(doc.getElementById('finder-data').textContent) : [], env.location.origin);}
        catch {if (wrap) wrap.hidden = false;status.textContent = 'El mapa no se ha podido preparar. Consulta las opciones de la lista.';element.hidden = true;return;}
        const groups = groupFinderClubs(items).filter(group => group.lat !== null), L = env.L;
        if (wrap) wrap.hidden = false;
        if (!L || !groups.length) {element.hidden = true;status.textContent = !L ? 'El mapa no está disponible. Puedes continuar desde la lista.' : 'Estas opciones no tienen ubicación disponible. Puedes continuar desde la lista.';return;}
        try {
            const reduced = env.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? true;
            element.hidden = false;
            map = L.map(element, {scrollWheelZoom:false, zoomAnimation:!reduced, fadeAnimation:!reduced});
            L.tileLayer(element.dataset.tilesUrl, {maxZoom:19, attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).addTo(map)
                .on('tileerror', () => {status.textContent = 'Algunas partes del mapa no se han cargado. La lista sigue disponible.';});
            const select = group => {
                for (const [id, marker] of markers) marker.getElement()?.classList.toggle('is-selected', id === group.id);
                for (const card of root.querySelectorAll('[data-finder-result]')) card.classList.toggle('is-selected', card.dataset.clubId === group.id);
                status.textContent = `${group.name}: ${group.items.length} ${group.items.length === 1 ? 'opción' : 'opciones'} en la lista.`;
            };
            groups.forEach((group, index) => {
                const marker = L.marker([group.lat, group.lng], {title:group.name, alt:group.name, keyboard:true,
                    icon:L.divIcon({className:'rp-finder-pin', html:String(index + 1), iconSize:[32,32], iconAnchor:[16,16]})}).addTo(map);
                marker.bindPopup(createFinderPopup(group, doc));marker.on('click', () => select(group));markers.set(group.id, marker);
            });
            map.fitBounds(groups.map(group => [group.lat, group.lng]), {padding:[32,32], maxZoom:13, animate:false});
            for (const button of root.querySelectorAll('[data-finder-locate]')) {
                const group = groups.find(candidate => candidate.id === button.dataset.finderLocate);
                if (!group) continue;
                const locate = () => {select(group);map.panTo([group.lat, group.lng], {animate:!reduced});markers.get(group.id)?.openPopup();wrap?.scrollIntoView({behavior:reduced?'auto':'smooth', block:'center'});};
                button.hidden = false;button.addEventListener('click', locate);listeners.push([button, locate]);
            }
            status.textContent = `Mapa de ${groups.length} ${groups.length === 1 ? 'club' : 'clubes'} con opciones. Selecciona un marcador o usa Ver en mapa.`;
        } catch {
            for (const [button, handler] of listeners) {button.hidden = true;button.removeEventListener('click', handler);}
            listeners.length = 0;try {map?.remove();} catch {} map = null;element.hidden = true;
            status.textContent = 'El mapa no está disponible. Puedes continuar desde la lista.';
        }
    };
    // El evento load espera al script de Leaflet; las tarjetas ya son utilizables.
    if (doc.readyState === 'complete') initMap();else env.addEventListener('load', initMap, {once:true});
    const destroy = () => {
        disposed = true;preset?.removeEventListener('click', useTomorrow);env.removeEventListener('load', initMap);
        for (const [button, handler] of listeners) {button.removeEventListener('click', handler);button.hidden = true;}
        map?.remove();mounted.delete(root);
    };
    const binding = {destroy};mounted.set(root, binding);return binding;
}
if (typeof document !== 'undefined') mountMatchFinder(document);
