{{-- Presentación de la portada, separada del cargador. --}}
<section class="rp-cinematic" data-rp-cinematic hidden role="dialog" aria-modal="true" aria-label="Presentación de Reserva Pistes"
         data-landscape-src="{{ \App\Support\FrontendAsset::url('brand/video/intro-landscape.mp4') }}"
         data-portrait-src="{{ \App\Support\FrontendAsset::url('brand/video/intro-portrait.mp4') }}">
    <div class="rp-cinematic__stage" data-cinematic-host aria-hidden="true"></div>
    <div class="rp-cinematic__preparing" aria-hidden="true"><i></i></div>
    <div class="rp-cinematic__top">
        <button class="rp-cinematic__skip" type="button" data-cinematic-skip>Saltar intro</button>
    </div>
    <span class="rp-cinematic__sr" role="status" data-cinematic-status>Presentación breve. Pulsa Escape para saltarla.</span>
</section>
