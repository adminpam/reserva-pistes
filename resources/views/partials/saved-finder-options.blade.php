@push('styles')
    <link rel="stylesheet" href="{{ \App\Support\FrontendAsset::url('ui/saved-options.css') }}">
    <script type="module" src="{{ \App\Support\FrontendAsset::url('ui/saved-options.js') }}"></script>
@endpush
<section class="rp-saved-panel" id="saved-options" data-saved-options hidden aria-labelledby="saved-options-heading">
    <header class="rp-saved-heading">
        <h2 id="saved-options-heading">Favoritos y filtros guardados</h2>
        <p>Guardados en este navegador.</p>
    </header>
    <div class="rp-saved-grid">
        <section aria-labelledby="saved-filters-heading">
            <h3 id="saved-filters-heading">Mis filtros</h3>
            <p class="rp-saved-description">Elige el día al reutilizar un filtro.</p>
            <form data-save-filters>
                <label for="saved-filter-name">Nombre del filtro</label>
                <div class="rp-saved-actions">
                    <input id="saved-filter-name" name="label" maxlength="60" required placeholder="Pádel por la tarde">
                    <button class="btn btn-primary" type="submit" data-quieto="true">Guardar filtro</button>
                </div>
            </form>
            <ul data-filter-list></ul>
        </section>
        <section aria-labelledby="saved-clubs-heading">
            <div class="rp-saved-card-heading">
                <h3 id="saved-clubs-heading">Mis clubes favoritos</h3>
                <a href="{{ route('home') }}">Explorar clubes</a>
            </div>
            <ul data-club-list></ul>
        </section>
    </div>
    <p class="rp-small" role="status"></p>
</section>
