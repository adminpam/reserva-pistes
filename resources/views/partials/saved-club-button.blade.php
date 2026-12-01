@push('styles')
    <link rel="stylesheet" href="{{ \App\Support\FrontendAsset::url('ui/saved-options.css') }}">
    <script type="module" src="{{ \App\Support\FrontendAsset::url('ui/saved-options.js') }}"></script>
@endpush
<div class="rp-club-favorites" data-saved-club data-club-id="{{ $club->id }}" data-club-name="{{ $club->name }}"
     data-club-url="{{ route('clubs.show', $club) }}" hidden>
    <div class="rp-saved-actions">
        <button class="btn btn-ghost rp-club-save" type="button" aria-pressed="false">
            <span class="rp-club-save__star" aria-hidden="true">★</span>
            <span data-club-save-label>Guardar en favoritos</span>
        </button>
        <a href="{{ route('finder.index') }}#saved-options">Ver mis favoritos</a>
    </div>
    <p role="status"></p>
</div>
