@extends('layouts.app')
@section('title', 'Encuentra mi partido — Reserva Pistes')
@push('head')
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=" crossorigin="">
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=" crossorigin="" defer></script>
@endpush
@push('styles')
<link rel="stylesheet" href="{{ \App\Support\FrontendAsset::url('ui/match-finder.css') }}">
<script type="module" src="{{ \App\Support\FrontendAsset::url('ui/match-finder.js') }}"></script>
@endpush
@section('content')
<div class="rp-finder" data-match-finder>
    <section class="rp-finder-hero" aria-labelledby="finder-title">
        <div><p class="rp-finder-eyebrow">Tu próximo plan, sobre el mapa</p><h1 id="finder-title">Encuentra mi partido</h1><p>Elige cuándo, qué te apetece y cuánto quieres gastar. Buscamos opciones reales para ti.</p></div>
        <div class="rp-finder-example"><span aria-hidden="true">↗</span><p>«Mañana por la tarde,<br>pádel o tenis, hasta 15 €»</p><span>Una búsqueda. Varias formas de jugar.</span></div>
    </section>
    <form class="rp-finder-form" method="GET" action="{{ route('finder.index') }}" data-finder-form>
        <input type="hidden" name="find" value="1">
        <fieldset class="rp-finder-sports"><legend>¿A qué jugamos?</legend><p id="finder-sports-help">Marca uno o varios. Buscamos alternativas de cualquiera de ellos.</p>
            <div class="rp-finder-sport-list">
            @foreach($sports as $sport)
                <div class="rp-finder-sport"><input type="checkbox" id="finder-sport-{{ $sport->id }}" name="sports[]" value="{{ $sport->slug }}" aria-describedby="finder-sports-help" @checked(in_array($sport->slug, $filters['sports'], true))><label for="finder-sport-{{ $sport->id }}">@include('partials.sport-icon', ['slug' => $sport->slug])<span>{{ $sport->name }}</span><i aria-hidden="true"></i></label></div>
            @endforeach
            </div>
            @if($sports->isEmpty())<p>Todavía no hay deportes disponibles.</p>@endif
        </fieldset>
        <div class="rp-finder-fields">
            <div class="rp-field"><label for="finder-date">Día</label><input id="finder-date" name="date" type="date" min="{{ now()->toDateString() }}" max="{{ now()->addDays(90)->toDateString() }}" value="{{ $filters['date'] }}" required></div>
            <div class="rp-field"><label for="finder-from">Desde</label><select id="finder-from" name="from_hour" required>@for($hour = 0; $hour < 24; $hour++)<option value="{{ $hour }}" @selected((string) $filters['from_hour'] === (string) $hour)>{{ sprintf('%02d:00', $hour) }}</option>@endfor</select></div>
            <div class="rp-field"><label for="finder-to">Hasta</label><select id="finder-to" name="to_hour" required>@for($hour = 1; $hour <= 24; $hour++)<option value="{{ $hour }}" @selected((string) $filters['to_hour'] === (string) $hour)>{{ sprintf('%02d:00', $hour) }}</option>@endfor</select></div>
            <div class="rp-field"><label for="finder-budget">Máximo por reserva (€)</label><input id="finder-budget" name="budget" type="text" inputmode="decimal" maxlength="7" pattern="(?:0|[1-9][0-9]{0,3})(?:[.,][0-9]{1,2})?" value="{{ $filters['budget'] }}" required aria-describedby="finder-price-help"></div>
            <div class="rp-field"><label for="finder-kind">Quiero encontrar</label><select id="finder-kind" name="kind"><option value="all" @selected($filters['kind'] === 'all')>Todas las opciones</option><option value="matches" @selected($filters['kind'] === 'matches')>Partidos con plazas</option><option value="courts" @selected($filters['kind'] === 'courts')>Pistas para organizar</option></select></div>
        </div>
        <div class="rp-finder-form-footer"><div><p id="finder-price-help">Importe total de la pista, no por persona. Los pagos de esta aplicación son de prueba.</p><button type="button" class="rp-finder-preset" data-finder-tomorrow="{{ now()->addDay()->toDateString() }}" hidden>Mañana por la tarde · 18–22 h</button></div><button class="btn btn-primary" type="submit" @disabled($sports->isEmpty())>Encontrar mi plan <span aria-hidden="true">↗</span></button></div>
    </form>
    @include('partials.saved-finder-options')
    @if($result !== null)
    <section class="rp-finder-results" aria-labelledby="finder-results-title">
        <div class="rp-finder-results-heading"><div><p class="rp-finder-eyebrow">Por qué encaja contigo</p><h2 id="finder-results-title">{{ $result['total'] === 1 ? 'Una opción para jugar' : $result['total'].' opciones para jugar' }}</h2><p>{{ \Illuminate\Support\Carbon::parse($result['date'])->translatedFormat('j \d\e F') }} · {{ sprintf('%02d:00–%02d:00', $filters['from_hour'], $filters['to_hour']) }} · hasta {{ \App\Support\Ui::euros($result['budget_cents']) }}</p></div><p>Primero partidos con plaza; después precio y hora.</p></div>
        @guest<p class="rp-finder-note"><a href="{{ route('login') }}">Entra con tu cuenta</a> para incluir partidos restringidos que encajen con el nivel de tu perfil.</p>@endguest
        @if($result['items'] === [])
            <div class="rp-finder-empty"><h3>Tu plan todavía no tiene hueco</h3><p>Prueba otra fecha, amplía la franja horaria o aumenta el presupuesto.</p><a href="#finder-date">Ajustar mi búsqueda ↑</a></div>
        @else
            <div class="rp-finder-map-wrap" data-finder-map-wrap hidden><div id="finder-map" role="region" aria-label="Mapa de las opciones encontradas" data-tiles-url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"></div><p data-finder-map-status role="status">Preparando el mapa. Todas las opciones están también en la lista.</p></div>
            <div class="rp-finder-grid">
            @foreach($result['items'] as $index => $option)
                <article class="rp-finder-card" id="finder-result-{{ $option['id'] }}" data-finder-result data-club-id="{{ $option['club_id'] }}">
                    <figure><img src="{{ $option['image_url'] }}" alt="Ilustración de {{ $option['sport_name'] }}" loading="lazy" width="480" height="280"><figcaption>Ilustración</figcaption><span class="rp-finder-type">{{ $option['kind'] === 'match' ? 'Partido con plazas' : 'Pista disponible' }}</span></figure>
                    <div class="rp-finder-card-body"><p class="rp-finder-card-sport">{{ $option['sport_name'] }} · {{ $option['time_label'] }}</p><h3>{{ $option['club_name'] }}</h3><p>{{ $option['court_name'] }}{{ $option['city'] ? ' · '.$option['city'] : '' }}</p><ul>@foreach($option['reasons'] as $reason)<li>{{ $reason }}</li>@endforeach</ul>
                    <div class="rp-finder-card-price"><strong>{{ \App\Support\Ui::euros($option['price_cents']) }}</strong><span>importe total de la reserva</span></div>
                    <div class="rp-finder-card-actions"><a class="btn btn-primary" href="{{ $option['url'] }}">{{ $option['kind'] === 'match' ? 'Ver partido' : 'Elegir esta pista' }} <span aria-hidden="true">→</span></a>@if($option['lat'] !== null)<button type="button" data-finder-locate="{{ $option['club_id'] }}" hidden>Ver en mapa</button>@endif</div></div>
                </article>
            @endforeach
            </div>
            @if($result['has_more'])<p class="rp-finder-note">Mostramos las primeras 24 opciones de {{ $result['total'] }}. Ajusta los filtros para concretar tu plan.</p>@endif
        @endif
        <p class="rp-finder-footnote">Consultado a las {{ \Illuminate\Support\Carbon::parse($result['checked_at'])->format('H:i:s') }}. Buscar no retiene horas: la disponibilidad, el precio y las plazas se comprueban de nuevo al continuar. Unirte a un partido no añade un pago en esta demo.</p>
    </section>
    <script type="application/json" id="finder-data">{!! json_encode($result['items'], JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_THROW_ON_ERROR) !!}</script>
    @elseif(!$searched)
        <section class="rp-finder-welcome"><span aria-hidden="true">↗</span><h2>Tu plan tiene más de una posibilidad.</h2><p>Te mostramos dónde hay hueco y por qué cada opción encaja con lo que buscas.</p></section>
    @endif
    <noscript><p class="rp-finder-note">Puedes buscar y consultar todas las opciones sin JavaScript. El mapa necesita JavaScript.</p></noscript>
</div>
@endsection
