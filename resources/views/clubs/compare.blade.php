@extends('layouts.app')
@section('title', 'Comparar clubes — Reserva Pistes')
@push('styles')
<link rel="stylesheet" href="{{ \App\Support\FrontendAsset::url('ui/club-comparison.css') }}">
@endpush

@section('content')
<section class="rp-compare-panel" aria-labelledby="compare-title">
    <h1 id="compare-title">Comparar clubes</h1>
    <p><a href="{{ route('home') }}#compare-heading">Elegir otros clubes</a></p>
    <table class="rp-compare-table">
        <thead><tr>
            <th scope="col">Club</th>
            @foreach($clubs as $club)
                <th scope="col">{{ $club->name }}</th>
            @endforeach
        </tr></thead>
        <tbody>
            <tr><th scope="row">Ubicación</th>
                @foreach($clubs as $club)
                    <td>{{ collect([$club->address, $club->city])->filter()->implode(', ') ?: 'Sin dirección' }}</td>
                @endforeach
            </tr>
            <tr><th scope="row">Deportes</th>
                @foreach($clubs as $club)
                    <td>{{ $club->courts->pluck('sport.name')->filter()->unique()->sort()->implode(', ') ?: 'Sin deportes' }}</td>
                @endforeach
            </tr>
            <tr><th scope="row">Pistas</th>
                @foreach($clubs as $club)
                    <td>{{ $club->courts->count() }}</td>
                @endforeach
            </tr>
            <tr><th scope="row">Precio por hora</th>
                @foreach($clubs as $club)
                    @php($price = $club->courts->min('price_per_hour'))
                    <td>{{ $price === null ? 'Sin tarifa' : 'Desde '.\App\Support\Ui::euros((int) $price) }}</td>
                @endforeach
            </tr>
            <tr><th scope="row">Disponibilidad</th>
                @foreach($clubs as $club)
                    <td><a href="{{ route('clubs.show', $club) }}" aria-label="Ver disponibilidad de {{ $club->name }}">Ver disponibilidad</a></td>
                @endforeach
            </tr>
        </tbody>
    </table>
</section>
@endsection
