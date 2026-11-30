<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\BookingCheckout;
use App\Models\Club;
use App\Models\Court;
use App\Models\Sport;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use Tests\TestCase;

class MatchFinderTest extends TestCase
{
    use RefreshDatabase;

    private Court $tennis;
    private Court $padel;
    private User $owner;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(Carbon::parse('2026-11-27 12:00:00'));
        $this->owner = User::factory()->create(['name' => 'Nombre privado', 'email' => 'privado@example.test']);
        foreach (['tenis' => [2, 1200], 'padel' => [4, 1500], 'futbol-sala' => [10, 300]] as $slug => [$capacity, $price]) {
            $sport = Sport::updateOrCreate(['slug' => $slug], ['name' => $slug, 'players_per_match' => $capacity]);
            $club = Club::create(['name' => 'Club '.$slug, 'city' => 'Sabadell', 'lat' => 41.5, 'lng' => 2.1]);
            $court = Court::create(['club_id' => $club->id, 'sport_id' => $sport->id, 'name' => 'Pista '.$slug,
                'price_per_hour' => $price, 'open_hour' => 18, 'close_hour' => 22]);
            if ($slug === 'tenis') $this->tennis = $court;
            if ($slug === 'padel') $this->padel = $court;
        }
    }

    protected function tearDown(): void
    {
        $this->travelBack();
        parent::tearDown();
    }

    private function query(array $changes = []): array
    {
        return array_replace(['date' => '2026-11-28', 'sports' => ['padel', 'tenis'],
            'from_hour' => 18, 'to_hour' => 20, 'budget' => '15', 'kind' => 'all'], $changes);
    }

    private function url(array $changes = []): string
    {
        return '/api/match-finder?'.http_build_query($this->query($changes));
    }

    private function booking(array $changes = []): Booking
    {
        return Booking::create(array_replace(['court_id' => $this->tennis->id, 'user_id' => $this->owner->id,
            'starts_at' => '2026-11-28 18:00:00', 'ends_at' => '2026-11-28 19:00:00',
            'status' => 'confirmed', 'is_open' => false, 'price_total' => 1200], $changes));
    }

    private function hold(array $changes = []): BookingCheckout
    {
        return BookingCheckout::create(array_replace(['id' => (string) Str::uuid(), 'user_id' => $this->owner->id,
            'court_id' => $this->padel->id, 'starts_at' => '2026-11-28 19:00:00', 'ends_at' => '2026-11-28 20:00:00',
            'expires_at' => now()->addMinutes(5), 'amount_cents' => 1500, 'is_open' => false, 'status' => 'pending'], $changes));
    }

    public function test_initial_page_and_navigation_are_public_and_do_not_search_or_write(): void
    {
        $this->get('/encuentra-partido')->assertOk()->assertSee('Encuentra mi partido')->assertSee('data-finder-form', false)->assertDontSee('id="finder-data"', false);
        $this->get('/')->assertOk()->assertSee(route('finder.index'), false);
        $this->assertDatabaseCount('bookings', 0);
        $this->assertDatabaseCount('booking_checkouts', 0);
    }

    public function test_sports_are_alternatives_across_separate_clubs_and_links_keep_the_slot(): void
    {
        $response = $this->getJson($this->url())->assertOk()->assertJsonPath('total', 4)->assertJsonCount(4, 'items');
        $this->assertEqualsCanonicalizing(['tenis', 'padel'], array_unique(array_column($response->json('items'), 'sport_slug')));
        $first = $response->json('items.0');
        $this->assertSame(1200, $first['price_cents']);
        $this->assertSame(300, $first['saving_cents']);
        parse_str(parse_url($first['url'], PHP_URL_QUERY), $query);
        $this->assertSame(['tenis'], $query['sports']);
        $this->assertSame('2026-11-28', $query['date']);
        $this->assertSame('18', $query['hour']);
        $this->assertSame('court-'.$this->tennis->id, parse_url($first['url'], PHP_URL_FRAGMENT));
        $this->assertCount(4, $first['reasons']);
    }

    public function test_invalid_filter_shapes_and_values_are_validation_errors(): void
    {
        foreach ([['sports' => 'padel'], ['sports' => [['padel']]], ['sports' => ['unknown']], ['sports' => ['padel', 'padel']],
            ['sports' => ['named' => 'padel']], ['date' => '2026-02-30'], ['date' => ['2026-11-28']],
            ['date' => '2026-11-28T12:00:00'], ['from_hour' => 24], ['from_hour' => [18]], ['to_hour' => [20]], ['to_hour' => 18], ['to_hour' => 25],
            ['budget' => '15.001'], ['budget' => '-1'], ['budget' => '1e3'], ['budget' => ['15']], ['kind' => ['all']]] as $changes) {
            $this->getJson($this->url($changes))->assertUnprocessable();
        }
        $this->getJson('/api/match-finder')->assertUnprocessable()->assertJsonValidationErrors(['date', 'sports', 'budget']);
        $this->get('/api/match-finder')->assertUnprocessable()->assertJsonValidationErrors('sports');
    }

    public function test_date_window_rejects_past_and_limits_the_future_to_ninety_days(): void
    {
        $this->getJson($this->url(['date' => '2026-11-26']))->assertUnprocessable()->assertJsonValidationErrors('date');
        $this->getJson($this->url(['date' => now()->addDays(90)->toDateString()]))->assertOk();
        $this->getJson($this->url(['date' => now()->addDays(91)->toDateString()]))->assertUnprocessable()->assertJsonValidationErrors('date');
    }

    public function test_budget_is_converted_exactly_from_decimal_or_comma_without_rounding_up(): void
    {
        $this->getJson($this->url(['budget' => '14,50']))->assertOk()->assertJsonPath('budget_cents', 1450)->assertJsonPath('total', 2);
        $this->tennis->update(['price_per_hour' => 1451]);
        $this->getJson($this->url(['budget' => '14.50']))->assertOk()->assertJsonPath('total', 0);
        $this->tennis->update(['price_per_hour' => 0]);
        $this->getJson($this->url(['budget' => '0']))->assertOk()->assertJsonPath('total', 2);
    }

    public function test_confirmed_overlaps_from_previous_day_and_active_holds_are_not_free(): void
    {
        $this->booking(['starts_at' => '2026-11-27 23:00:00', 'ends_at' => '2026-11-28 18:30:00']);
        $hold = $this->hold();
        $response = $this->getJson($this->url())->assertOk()->assertJsonPath('total', 2);
        $ids = array_column($response->json('items'), 'id');
        $this->assertContains('court-'.$this->tennis->id.'-19', $ids);
        $this->assertContains('court-'.$this->padel->id.'-18', $ids);
        $response->assertDontSee($hold->id, false)->assertDontSee($this->owner->email, false);
    }

    public function test_cancelled_bookings_and_expired_holds_release_the_hours_without_a_write(): void
    {
        $this->booking(['status' => 'cancelled']);
        $hold = $this->hold(['expires_at' => now()]);
        $this->getJson($this->url())->assertOk()->assertJsonPath('total', 4);
        $this->assertSame('pending', $hold->fresh()->status);
        $this->assertDatabaseCount('bookings', 1);
        $this->assertDatabaseCount('booking_checkouts', 1);
    }

    public function test_current_past_and_closed_hours_are_not_suggested(): void
    {
        $this->tennis->update(['open_hour' => 10]);
        $this->getJson($this->url(['date' => '2026-11-27', 'from_hour' => 11, 'to_hour' => 14]))
            ->assertOk()->assertJsonPath('total', 1)->assertJsonPath('items.0.time_label', '13:00–14:00');
        $this->getJson($this->url(['from_hour' => 21, 'to_hour' => 24]))->assertOk()->assertJsonPath('total', 2);
    }

    public function test_match_uses_snapshot_price_and_capacity_without_exposing_player_details(): void
    {
        $match = $this->booking(['is_open' => true, 'price_total' => 900]);
        $match->players()->attach($this->owner);
        $this->tennis->update(['price_per_hour' => 9900]);
        $this->getJson($this->url(['kind' => 'matches']))->assertOk()->assertJsonPath('total', 1)
            ->assertJsonPath('items.0.id', 'match-'.$match->id)->assertJsonPath('items.0.free_places', 1)
            ->assertJsonPath('items.0.price_cents', 900)->assertDontSee('Nombre privado')->assertDontSee($this->owner->email, false)
            ->assertJsonMissingPath('items.0.user_id')->assertJsonMissingPath('items.0.players');
    }

    public function test_full_private_cancelled_and_started_matches_are_excluded(): void
    {
        $full = $this->booking(['is_open' => true]);
        $full->players()->attach([$this->owner->id, User::factory()->create()->id]);
        $this->booking(['is_open' => false]);
        $this->booking(['is_open' => true, 'status' => 'cancelled']);
        $this->booking(['is_open' => true, 'starts_at' => '2026-11-27 11:00:00', 'ends_at' => '2026-11-27 12:00:00']);
        $this->getJson($this->url(['kind' => 'matches']))->assertOk()->assertJsonPath('total', 0);
    }

    public function test_restricted_match_requires_the_real_profile_level(): void
    {
        $this->booking(['is_open' => true, 'min_level' => 2, 'max_level' => 3]);
        $this->getJson($this->url(['kind' => 'matches']))->assertOk()->assertJsonPath('total', 0);
        $viewer = User::factory()->create();
        $this->actingAs($viewer)->getJson($this->url(['kind' => 'matches']))->assertOk()->assertJsonPath('total', 0);
        $level = $viewer->sportLevels()->create(['sport_id' => $this->tennis->sport_id, 'level' => 1]);
        $this->actingAs($viewer->fresh())->getJson($this->url(['kind' => 'matches']))->assertOk()->assertJsonPath('total', 0);
        $level->update(['level' => 3]);
        $this->actingAs($viewer->fresh())->getJson($this->url(['kind' => 'matches']))->assertOk()->assertJsonPath('total', 1);
    }

    public function test_own_and_already_joined_matches_are_excluded(): void
    {
        $viewer = User::factory()->create();
        $this->booking(['is_open' => true, 'user_id' => $viewer->id]);
        $joined = $this->booking(['is_open' => true, 'starts_at' => '2026-11-28 19:00:00', 'ends_at' => '2026-11-28 20:00:00']);
        $joined->players()->attach($viewer);
        $this->actingAs($viewer)->getJson($this->url(['kind' => 'matches']))->assertOk()->assertJsonPath('total', 0);
    }

    public function test_result_limit_is_explicit_stable_and_read_only(): void
    {
        for ($index = 0; $index < 13; $index++) {
            Court::create(['club_id' => $this->tennis->club_id, 'sport_id' => $this->tennis->sport_id,
                'name' => 'Pista adicional '.$index, 'price_per_hour' => 1200, 'open_hour' => 18, 'close_hour' => 20]);
        }
        $first = $this->getJson($this->url())->assertOk()->assertJsonPath('total', 30)->assertJsonPath('has_more', true)->assertJsonCount(24, 'items');
        $second = $this->getJson($this->url())->assertOk();
        $this->assertSame(array_column($first->json('items'), 'id'), array_column($second->json('items'), 'id'));
        $this->assertDatabaseCount('bookings', 0);
        $this->assertDatabaseCount('booking_players', 0);
        $this->assertDatabaseCount('booking_checkouts', 0);
        $this->assertDatabaseCount('demo_payments', 0);
    }

    public function test_invalid_html_query_renders_errors_without_array_to_string_or_redirect_loop(): void
    {
        $this->get('/encuentra-partido?'.http_build_query($this->query(['find' => 1, 'budget' => ['15'], 'date' => ['bad']])))
            ->assertUnprocessable()->assertSee('Encuentra mi partido')->assertSee('presupuesto')->assertDontSee('Array to string');
    }

    public function test_html_cards_and_embedded_json_escape_names_and_keep_real_links(): void
    {
        $name = '</script><img src=x onerror=alert(1)>';
        $this->tennis->club->update(['name' => $name]);
        $this->get('/encuentra-partido?'.http_build_query($this->query(['find' => 1])))
            ->assertOk()->assertSee($name)->assertDontSee($name, false)->assertSee('id="finder-data"', false)
            ->assertSee('Por qué encaja contigo')->assertSee('12,00 €')->assertSee('data-finder-locate', false);
    }

    public function test_result_link_preselects_the_real_hour_and_occupied_hours_cannot_be_checked(): void
    {
        $viewer = User::factory()->create();
        $option = $this->getJson($this->url(['from_hour' => 19, 'budget' => '12', 'kind' => 'courts']))->assertOk()->json('items.0');
        $target = parse_url($option['url'], PHP_URL_PATH).'?'.parse_url($option['url'], PHP_URL_QUERY);
        $response = $this->actingAs($viewer)->get($target)->assertOk();
        $dom = new \DOMDocument();@$dom->loadHTML($response->getContent());$xpath = new \DOMXPath($dom);
        $this->assertSame(1, $xpath->query('//input[@id="court-'.$this->tennis->id.'-hour-19" and @checked]')->length);
        $this->booking(['starts_at' => '2026-11-28 19:00:00', 'ends_at' => '2026-11-28 20:00:00']);
        $response = $this->get($target)->assertOk();@$dom->loadHTML($response->getContent());$xpath = new \DOMXPath($dom);
        $this->assertSame(0, $xpath->query('//input[@id="court-'.$this->tennis->id.'-hour-19" and @checked]')->length);
        $this->assertSame(1, $xpath->query('//input[@id="court-'.$this->tennis->id.'-hour-19" and @disabled]')->length);
    }

    public function test_invalid_coordinates_keep_the_option_in_the_list_and_no_store_applies(): void
    {
        $this->tennis->club->update(['lat' => 91, 'lng' => 2.1]);
        $response = $this->getJson($this->url())->assertOk()->assertJsonPath('items.0.lat', null)->assertJsonPath('total', 4);
        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control'));
        $this->assertStringContainsString('private', $response->headers->get('Cache-Control'));
    }
}
