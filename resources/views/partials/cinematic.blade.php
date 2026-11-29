{{-- Escena 3D local, independiente del cargador y sin vídeo externo. --}}
<section class="rp-cinematic" data-rp-cinematic hidden role="dialog" aria-modal="true" aria-label="Presentación 3D de Reserva Pistes"
         data-scene-src="{{ \App\Support\FrontendAsset::url('brand/serve3d/scene.js') }}"
         data-engine-src="{{ \App\Support\FrontendAsset::url('brand/serve3d/three-r165.a25dae49acd53b68.js') }}">
    <div class="rp-cinematic__stage" data-cinematic-host aria-hidden="true"></div>
    <div class="rp-cinematic__preparing" aria-hidden="true"><span>Preparando la pista</span><i></i></div>
    <div class="rp-cinematic__shade" aria-hidden="true"></div>
    <div class="rp-cinematic__top">
        <span class="rp-cinematic__brand" aria-hidden="true">Reserva<span>Pistes</span><i></i></span>
        <button class="rp-cinematic__skip" type="button" data-cinematic-skip>Saltar intro <span aria-hidden="true">↗</span></button>
    </div>
    <div class="rp-cinematic__bottom" aria-hidden="true">
        <span class="rp-cinematic__eyebrow">EL PRIMER SERVICIO</span>
        <p>Tu pista. Tu partido.</p>
        <span class="rp-cinematic__line"><i></i></span>
    </div>
    <span class="rp-cinematic__sr" role="status" data-cinematic-status>Presentación breve. Pulsa Escape para saltarla.</span>
</section>
