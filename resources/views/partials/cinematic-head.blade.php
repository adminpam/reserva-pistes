{{-- La presentación de vídeo tiene su propia marca de sesión; no cambia el cargador. --}}
<link rel="stylesheet" href="{{ \App\Support\FrontendAsset::url('brand/cinematic.css') }}">
<script data-cinematic-gate>
(() => {
    try {
        if (sessionStorage.getItem('rp-cinematic-video-v1') === '1' || window.matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData) return;
        sessionStorage.setItem('rp-cinematic-video-v1', '1');
        document.documentElement.classList.add('rp-cinematic-pending');
        // Respaldo independiente si no llega el módulo; también admite carga inicial lenta.
        window.setTimeout(() => {
            document.documentElement.classList.remove('rp-cinematic-pending', 'rp-cinematic-playing');
            const scene = document.querySelector('[data-rp-cinematic]');
            if (scene) scene.hidden = true;
            document.querySelectorAll('[data-rp-cinematic-inert]').forEach(element => {
                element.inert = false;
                element.removeAttribute('data-rp-cinematic-inert');
            });
        }, 24000);
    } catch { /* Sin almacenamiento se omite para no repetirla en cada navegación. */ }
})();
</script>
<script type="module" src="{{ \App\Support\FrontendAsset::url('brand/cinematic.js') }}"></script>
