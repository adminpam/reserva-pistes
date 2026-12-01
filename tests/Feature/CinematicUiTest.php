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

    public function test_home_offers_two_local_sources_without_preloading_video(): void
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
        $this->assertStringContainsString('brand/video/intro-landscape.mp4?v=', $scene->item(0)->getAttribute('data-landscape-src'));
        $this->assertStringContainsString('brand/video/intro-portrait.mp4?v=', $scene->item(0)->getAttribute('data-portrait-src'));
        $this->assertSame(1, $xpath->query('//*[@data-rp-cinematic]//*[@data-cinematic-host]')->length);
        $this->assertSame(0, $xpath->query('//*[@data-rp-cinematic]//canvas')->length);
        $this->assertSame(1, $xpath->query('//*[@data-rp-cinematic]//button[@data-cinematic-skip and @type="button"]')->length);
        $this->assertSame(1, $xpath->query('//*[@data-rp-loader and @data-mode="page"]')->length);
    }

    public function test_authentication_pages_do_not_offer_or_load_the_scene(): void
    {
        foreach (['/login', '/register'] as $path) {
            $this->get($path)->assertOk()->assertDontSee('data-rp-cinematic', false)
                ->assertDontSee('brand/cinematic.js', false)->assertDontSee('brand/video/', false);
        }
    }

    public function test_private_profile_does_not_repeat_the_home_presentation(): void
    {
        $this->actingAs(User::factory()->create())->get('/profile')->assertOk()
            ->assertDontSee('data-rp-cinematic', false)->assertDontSee('brand/cinematic.js', false);
    }
}
