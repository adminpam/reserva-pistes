@extends('layouts.app')
@section('title', 'Cancha viva — Reserva Pistes')

@push('styles')
<link rel="stylesheet" href="{{ \App\Support\FrontendAsset::url('ui/match-finder.css') }}">
<link rel="stylesheet" href="{{ \App\Support\FrontendAsset::url('ui/live-court.css') }}">
@endpush

@section('content')
<div class="rp-finder rp-live-court">
    <header class="rp-finder-hero">
        <div>
            <p class="rp-finder-eyebrow">Hoy · {{ $checked_at->locale('es')->isoFormat('D [de] MMMM') }}</p>
            <h1>Cancha viva</h1>
            <p>Encuentra dónde jugar hoy. Elige un partido con plazas o una pista libre para organizar el tuyo.</p>
        </div>
        <div>
            <p>Disponibilidad consultada a las {{ $checked_at->format('H:i') }}.</p>
            <a class="btn btn-primary" href="{{ route('live-court.index') }}">Actualizar disponibilidad</a>
        </div>
    </header>

    @foreach(['match' => 'Partidos con plazas', 'court' => 'Próximas pistas libres'] as $kind => $title)
        @php($options = $groups->get($kind, collect()))
        <section class="rp-live-section" aria-labelledby="live-{{ $kind }}">
            <h2 id="live-{{ $kind }}">{{ $title }}</h2>
            @if($options->isEmpty())
                <div class="rp-finder-empty">
                    <p>{{ $kind === 'match' ? 'No hay partidos con plazas para ti en lo que queda de hoy.' : 'No quedan pistas libres para hoy.' }}</p>
                    <a href="{{ route('finder.index') }}">Buscar otro día</a>
                </div>
            @else
                <ul class="rp-live-grid">
                    @foreach($options->take(6) as $option)
                        <li class="rp-finder-card">
                            <div class="rp-finder-card-body">
                                <p class="rp-finder-card-sport">{{ $option['sport_name'] }} · {{ $option['time_label'] }}</p>
                                <h3>{{ $option['club_name'] }}</h3>
                                <p>{{ $option['court_name'] }}{{ $option['city'] ? ' · '.$option['city'] : '' }}</p>
                                @if($kind === 'match')
                                    <p>{{ $option['free_places'] === 1 ? '1 plaza libre' : $option['free_places'].' plazas libres' }}</p>
                                @else
                                    <p>{{ \App\Support\Ui::euros($option['price_cents']) }} por la pista</p>
                                @endif
                                <div class="rp-finder-card-actions">
                                    <a class="btn btn-primary" href="{{ $option['url'] }}">{{ $kind === 'match' ? 'Ver partido' : 'Ver pista y hora' }}</a>
                                </div>
                            </div>
                        </li>
                    @endforeach
                </ul>
                @if($options->count() > 6)
                    <p>Mostramos las 6 opciones más próximas. <a href="{{ route('finder.index') }}">Buscar más opciones</a></p>
                @endif
            @endif
        </section>
    @endforeach
</div>
@endsection
