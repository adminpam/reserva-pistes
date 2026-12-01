export function bindMobileMenu(menu, doc = menu.ownerDocument) {
    // Leaflet y otros controles pueden detener la propagación en la fase de burbujeo.
    function closeOutside(event) {
        if (menu.open && !menu.contains(event.target)) menu.open = false;
    }

    doc.addEventListener('pointerdown', closeOutside, true);
    doc.addEventListener('click', closeOutside, true);
    menu.addEventListener('keydown', event => {
        if (event.key !== 'Escape' || !menu.open) return;
        event.preventDefault();
        menu.open = false;
        menu.querySelector('summary')?.focus();
    });
}

if (typeof document !== 'undefined') {
    document.querySelectorAll('details.nav-menu').forEach(menu => bindMobileMenu(menu));
}
