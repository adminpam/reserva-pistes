<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Route;
use Tests\Support\CreatesDemoCheckout;
use Tests\TestCase;

class FormSubmissionTest extends TestCase
{
    use RefreshDatabase, CreatesDemoCheckout;

    private function asyncHeaders(): array
    {
        return ['Accept' => 'application/json', 'X-Requested-With' => 'XMLHttpRequest', 'X-Reserva-Pistes-Form' => '1'];
    }

    private function passwordInput(array $changes = []): array
    {
        return array_replace(['current_password' => 'AnteriorPrueba09!', 'password' => 'NuevaPrueba09!', 'password_confirmation' => 'NuevaPrueba09!'], $changes);
    }

    public function test_wrong_current_password_returns_field_error_without_redirect_or_change(): void
    {
        $this->player->update(['password' => Hash::make('AnteriorPrueba09!')]);
        $this->actingAs($this->player)->withHeaders($this->asyncHeaders())
            ->patch('/profile/password', $this->passwordInput(['current_password' => 'Incorrecta09!']))
            ->assertUnprocessable()->assertJsonValidationErrors('current_password');
        $this->assertTrue(Hash::check('AnteriorPrueba09!', $this->player->fresh()->password));
    }

    public function test_password_confirmation_and_required_fields_remain_server_validated(): void
    {
        $this->actingAs($this->player)->withHeaders($this->asyncHeaders())->patch('/profile/password', [])
            ->assertUnprocessable()->assertJsonValidationErrors(['current_password', 'password']);
    }

    public function test_success_returns_redirect_data_and_keeps_flash_for_final_page(): void
    {
        $this->actingAs($this->player)->from('/profile')->withHeaders($this->asyncHeaders())
            ->patch('/profile', ['name' => 'Nombre ficticio actualizado'])
            ->assertOk()->assertJsonPath('redirect', url('/profile'))->assertSessionHas('ok', 'Perfil actualizado.');
        $this->assertSame('Nombre ficticio actualizado', $this->player->fresh()->name);
    }

    public function test_native_form_without_custom_header_keeps_its_normal_redirect(): void
    {
        $this->actingAs($this->player)->from('/profile')->patch('/profile', ['name' => 'Nombre ficticio'])
            ->assertRedirect('/profile')->assertSessionHas('ok');
    }

    public function test_classic_invalid_form_keeps_session_errors(): void
    {
        $this->actingAs($this->player)->from('/profile')->patch('/profile', ['name' => ''])
            ->assertRedirect('/profile')->assertSessionHasErrors('name');
    }

    public function test_login_credentials_error_becomes_422_instead_of_redirecting_to_html(): void
    {
        $this->withHeaders($this->asyncHeaders())->post('/login', ['email' => $this->player->email, 'password' => 'Incorrecta09!'])
            ->assertUnprocessable()->assertJsonPath('errors.email.0', 'Credenciales incorrectas.')
            ->assertSessionMissing('errors')->assertSessionMissing('_old_input');
        $this->assertGuest();
    }

    public function test_named_error_bags_are_included_in_the_async_response(): void
    {
        Route::middleware('web')->post('/_test/form-named-errors', fn () => back()->withErrors(['second' => 'Elige dos clubes distintos.'], 'clubComparison'));
        $this->withHeaders($this->asyncHeaders())->post('/_test/form-named-errors')
            ->assertUnprocessable()->assertJsonPath('errors.second.0', 'Elige dos clubes distintos.');
    }

    public function test_invalid_organizer_level_returns_422_without_creating_a_hold(): void
    {
        $this->actingAs($this->player)->withHeaders($this->asyncHeaders())->post('/bookings', $this->selection(['is_open' => '1', 'min_level' => 3, 'max_level' => 4]))
            ->assertUnprocessable()->assertJsonValidationErrors('min_level');
        $this->assertDatabaseCount('booking_checkouts', 0);
        $this->assertDatabaseCount('bookings', 0);
    }

    public function test_repeated_async_booking_keeps_a_single_hold_and_same_destination(): void
    {
        $selection = $this->selection();
        $this->actingAs($this->player)->withHeaders($this->asyncHeaders());
        $expected = route('checkout.show', ['checkout' => $selection['checkout_key']]);
        $this->post('/bookings', $selection)->assertOk()->assertJsonPath('redirect', $expected);
        $this->post('/bookings', $selection)->assertOk()->assertJsonPath('redirect', $expected);
        $this->assertDatabaseCount('booking_checkouts', 1);
        $this->assertDatabaseCount('bookings', 0);
    }

    public function test_invalid_payment_does_not_confirm_or_consume_the_hold(): void
    {
        $checkout = $this->begin();
        $data = $this->card();
        $data['payment']['holder'] = 'Titular incorrecto';
        $this->withHeaders($this->asyncHeaders())->post(route('checkout.pay', $checkout), $data)
            ->assertUnprocessable()->assertJsonValidationErrors('payment.holder');
        $this->assertSame('pending', $checkout->fresh()->status);
        $this->assertDatabaseCount('bookings', 0);
    }

    public function test_comparison_validation_returns_json_without_loading_the_results(): void
    {
        $this->withHeaders($this->asyncHeaders())->get('/comparar-clubes?first='.$this->court->club_id.'&second='.$this->court->club_id)
            ->assertUnprocessable()->assertJsonValidationErrors('clubs');
    }
    public function test_wrong_current_password_and_mismatched_confirmation_are_reported_together(): void
    {
        $this->player->update(['password' => Hash::make('AnteriorPrueba09!')]);
        $before = $this->player->fresh()->password;
        $this->actingAs($this->player)->withHeaders($this->asyncHeaders())
            ->patch('/profile/password', $this->passwordInput(['current_password' => 'Incorrecta09!', 'password_confirmation' => 'DistintaPrueba09!']))
            ->assertUnprocessable()->assertJsonValidationErrors(['current_password', 'password']);
        $this->assertSame($before, $this->player->fresh()->password);
    }

    public function test_wrong_current_password_is_checked_even_if_the_new_password_is_short(): void
    {
        $this->player->update(['password' => Hash::make('AnteriorPrueba09!')]);
        $this->actingAs($this->player)->withHeaders($this->asyncHeaders())
            ->patch('/profile/password', $this->passwordInput(['current_password' => 'Incorrecta09!', 'password' => 'corta', 'password_confirmation' => 'corta']))
            ->assertUnprocessable()->assertJsonValidationErrors(['current_password', 'password']);
        $this->assertTrue(Hash::check('AnteriorPrueba09!', $this->player->fresh()->password));
    }

    public function test_correct_current_password_does_not_get_an_error_for_mismatched_confirmation(): void
    {
        $this->player->update(['password' => Hash::make('AnteriorPrueba09!')]);
        $response = $this->actingAs($this->player)->withHeaders($this->asyncHeaders())
            ->patch('/profile/password', $this->passwordInput(['password_confirmation' => 'DistintaPrueba09!']))
            ->assertUnprocessable()->assertJsonValidationErrors('password');
        $this->assertArrayNotHasKey('current_password', $response->json('errors'));
        $this->assertTrue(Hash::check('AnteriorPrueba09!', $this->player->fresh()->password));
    }

    public function test_native_form_also_collects_both_errors_without_changing_the_password(): void
    {
        $this->player->update(['password' => Hash::make('AnteriorPrueba09!')]);
        $this->actingAs($this->player)->from('/profile')
            ->patch('/profile/password', $this->passwordInput(['current_password' => 'Incorrecta09!', 'password_confirmation' => 'DistintaPrueba09!']))
            ->assertRedirect('/profile')->assertSessionHasErrors(['current_password', 'password']);
        $this->assertTrue(Hash::check('AnteriorPrueba09!', $this->player->fresh()->password));
    }

}
