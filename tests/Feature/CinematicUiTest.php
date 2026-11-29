<?php

namespace Tests\Feature;

use App\Models\User;
use DOMDocument;
use DOMXPath;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CinematicUiTest extends TestCase
{
    use RefreshDatabase;

    public function test_home_offers_a_skippable_local_3d_scene_without_video(): void
    {
        $response = $this->get('/')->assertOk()->assertSee('data-cinematic-gate', false)
            ->assertSee('brand/cinematic.js', false)->assertSee('brand/cinematic.css', false)
            ->assertDontSee('first-serve.mp4', false)->assertDontSee('<video', false);
        $doc = new DOMDocument();
        $before = libxml_use_internal_errors(true);
        $doc->loadHTML('<?xml encoding="UTF-8">'.$response->getContent());
        libxml_clear_errors();
        libxml_use_internal_errors($before);
        $xpath = new DOMXPath($doc);
        $scene = $xpath->query('//*[@data-rp-cinematic]');
        $this->assertSame(1, $scene->length);
        $this->assertTrue($scene->item(0)->hasAttribute('hidden'));
        $this->assertStringContainsString('brand/serve3d/scene.js?v=', $scene->item(0)->getAttribute('data-scene-src'));
        $this->assertStringContainsString('brand/serve3d/three-r165.', $scene->item(0)->getAttribute('data-engine-src'));
        $this->assertStringContainsString('.js?v=', $scene->item(0)->getAttribute('data-engine-src'));
        // El renderer y el motor se crean solo si la presentación va a mostrarse.
        $this->assertSame(1, $xpath->query('//*[@data-rp-cinematic]//*[@data-cinematic-host]')->length);
        $this->assertSame(0, $xpath->query('//*[@data-rp-cinematic]//canvas')->length);
        $this->assertSame(1, $xpath->query('//*[@data-rp-cinematic]//button[@data-cinematic-skip and @type="button"]')->length);
        $this->assertSame(1, $xpath->query('//*[@data-rp-loader and @data-mode="page"]')->length);
    }

    public function test_authentication_pages_do_not_offer_or_load_the_scene(): void
    {
        foreach (['/login', '/register'] as $path) {
            $this->get($path)->assertOk()->assertDontSee('data-rp-cinematic', false)
                ->assertDontSee('brand/cinematic.js', false)->assertDontSee('brand/serve3d/', false);
        }
    }

    public function test_private_profile_does_not_repeat_the_home_presentation(): void
    {
        $this->actingAs(User::factory()->create())->get('/profile')->assertOk()
            ->assertDontSee('data-rp-cinematic', false)->assertDontSee('brand/cinematic.js', false);
    }
}
