<?php

namespace App\Services;

use App\Models\Booking;
use App\Models\Court;
use App\Models\User;
use App\Support\Ui;
use Illuminate\Support\Carbon;

// Lectura de alternativas reales. La confirmación sigue pasando por los servicios
// existentes, que vuelven a comprobar hora, capacidad, nivel y precio.
class MatchFinder
{
    public function search(array $filters, ?User $user = null, bool $agenda = false): array
    {
        $checkedAt = now();
        $day = Carbon::createFromFormat('!Y-m-d', $filters['date']);
        $start = $day->copy()->setTime((int) $filters['from_hour'], 0);
        $end = $day->copy()->setTime((int) $filters['to_hour'], 0);
        $parts = explode('.', str_replace(',', '.', $filters['budget']));
        $budget = (int) $parts[0] * 100 + (int) str_pad($parts[1] ?? '', 2, '0');
        $courts = Court::with('club', 'sport')->whereHas('sport',
            fn ($query) => $query->whereIn('slug', $filters['sports']))->orderBy('id')->get();
        $items = [];
        $base = function (Court $court, Carbon $begins, Carbon $ends, int $price) use ($budget, $filters): array {
            $club = $court->club;
            $lat = is_numeric($club->lat) ? (float) $club->lat : null;
            $lng = is_numeric($club->lng) ? (float) $club->lng : null;
            if ($lat === null || $lng === null || abs($lat) > 90 || abs($lng) > 180) {
                $lat = $lng = null;
            }
            return ['club_id' => (int) $club->id, 'club_name' => $club->name, 'city' => $club->city,
                'court_id' => (int) $court->id, 'court_name' => $court->name,
                'sport_slug' => $court->sport->slug, 'sport_name' => $court->sport->name,
                'lat' => $lat, 'lng' => $lng, 'image_url' => Ui::sportThumb($court->sport->slug),
                'starts_at' => $begins->toIso8601String(), 'ends_at' => $ends->toIso8601String(),
                'time_label' => $begins->format('H:i').'–'.$ends->format('H:i'),
                'price_cents' => $price, 'saving_cents' => $budget - $price,
                'reasons' => [$court->sport->name.' está entre tus deportes.',
                    'Dentro de tu franja '.sprintf('%02d:00–%02d:00', $filters['from_hour'], $filters['to_hour']).'.',
                    $budget > $price ? Ui::euros($budget - $price).' por debajo de tu límite.' : 'Encaja exactamente en tu presupuesto.']];
        };
        if ($filters['kind'] !== 'matches' && $courts->isNotEmpty()) {
            $busy = Booking::occupiedIntervals($courts->modelKeys(), $day, $day->copy()->addDay(), null, $checkedAt)
                ->get()->groupBy('court_id');
            foreach ($courts as $court) {
                if (! $court->club || ! $court->sport || $court->price_per_hour > $budget) {
                    continue;
                }
                $intervals = $busy->get($court->id, collect());
                $firstHour = max((int) $court->open_hour, (int) $filters['from_hour']);
                $lastHour = min((int) $court->close_hour, (int) $filters['to_hour']);
                for ($hour = $firstHour; $hour < $lastHour; $hour++) {
                    $begins = $day->copy()->setTime($hour, 0);
                    $ends = $begins->copy()->addHour();
                    if (! $begins->gt($checkedAt) || $intervals->contains(fn ($interval) =>
                        $interval->starts_at->lt($ends) && $interval->ends_at->gt($begins))) {
                        continue;
                    }
                    $item = $base($court, $begins, $ends, (int) $court->price_per_hour);
                    $item += ['id' => 'court-'.$court->id.'-'.$hour, 'kind' => 'court', 'free_places' => null,
                        'url' => route('clubs.show', ['club' => $court->club_id, 'sports' => [$court->sport->slug],
                            'date' => $filters['date'], 'court' => $court->id, 'hour' => $hour]).'#court-'.$court->id];
                    $item['reasons'][] = 'Hora libre al consultar; puedes organizar tu partido.';
                    $items[] = $item;
                }
            }
        }
        if ($filters['kind'] !== 'courts' && $courts->isNotEmpty()) {
            $user?->loadMissing('sportLevels');
            $matches = Booking::with('court.club', 'court.sport')->withCount('players')
                ->whereIn('court_id', $courts->modelKeys())->where('status', 'confirmed')->where('is_open', true)
                ->where('starts_at', '>', $checkedAt)->where('starts_at', '>=', $start)->where('ends_at', '<=', $end)
                ->where('price_total', '<=', $budget)
                ->when($user, fn ($query) => $query->where('user_id', '!=', $user->id)
                    ->whereDoesntHave('players', fn ($players) => $players->where('users.id', $user->id)))
                ->orderBy('id')->get();
            foreach ($matches as $match) {
                $court = $match->court;
                if (! $court?->club || ! $court->sport) {
                    continue;
                }
                $free = max(0, (int) $court->sport->players_per_match - (int) $match->players_count);
                if ($free === 0 || ! $match->levelFits($user?->levelFor($court->sport_id))) {
                    continue;
                }
                $item = $base($court, $match->starts_at, $match->ends_at, (int) $match->price_total);
                $item += ['id' => 'match-'.$match->id, 'kind' => 'match', 'free_places' => $free,
                    'url' => route('matches.index', ['sports' => [$court->sport->slug], 'club' => $court->club->name]).'#match-'.$match->id];
                $item['reasons'][] = $free === 1 ? 'Queda una plaza para ti.' : 'Quedan '.$free.' plazas.';
                $item['reasons'][] = $match->min_level !== null || $match->max_level !== null
                    ? 'Tu nivel encaja en el rango del partido.' : 'Partido sin restricción de nivel.';
                $items[] = $item;
            }
        }
        if ($agenda) {
            usort($items, fn ($a, $b) => [$a['starts_at'], $a['price_cents'], $a['id']]
                <=> [$b['starts_at'], $b['price_cents'], $b['id']]);

            return ['checked_at' => $checkedAt, 'groups' => collect($items)->groupBy('kind')];
        }

        usort($items, fn ($a, $b) => [$a['kind'] === 'match' ? 0 : 1, $a['price_cents'], $a['starts_at'], $a['id']]
            <=> [$b['kind'] === 'match' ? 0 : 1, $b['price_cents'], $b['starts_at'], $b['id']]);

        return ['checked_at' => $checkedAt->toIso8601String(), 'date' => $filters['date'],
            'budget_cents' => $budget, 'total' => count($items), 'has_more' => count($items) > 24,
            'items' => array_slice($items, 0, 24)];
    }
}
