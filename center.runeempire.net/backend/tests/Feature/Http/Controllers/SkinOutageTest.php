<?php

namespace Tests\Feature\Http\Controllers;

use App\Models\Account;
use App\Support\PluginDatabase;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/**
 * Review 2026-11-16, PLAYER-2: during a textures.minecraft.net outage the failure is remembered
 * per texture, so a page of heads with different skins waits for one
 * timeout per head, not one for the page (SkinTextures::FAILURE_CACHE_SECONDS).
 */
class SkinOutageTest extends TestCase
{
    use LazilyRefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Http::preventStrayRequests();
    }

    /**
     * A player who chose a premium player's skin in SkinRestorer, with its own texture.
     */
    private function playerWithSkin(string $name, string $hash): void
    {
        $account = Account::factory()->create(['display_name' => $name]);
        $premiumUuid = substr($hash, 0, 8).'-0000-0000-0000-000000000000';
        PluginDatabase::table('skinrestorer', 'players')->insert([
            'uuid' => $account->uuid, 'skin_identifier' => $premiumUuid, 'skin_variant' => null, 'skin_type' => 'PLAYER',
        ]);
        PluginDatabase::table('skinrestorer', 'player_skins')->insert([
            'uuid' => $premiumUuid, 'last_known_name' => 'Someone', 'signature' => 'sig', 'timestamp' => 1794423914,
            'value' => base64_encode((string) json_encode(['textures' => ['SKIN' => ['url' => "http://textures.minecraft.net/texture/{$hash}"]]])),
        ]);
    }

    /**
     * The overview's friends list during an outage: one head per friend.
     * Each request sent to Mojang is one 5-second wait (SkinTextures::download).
     *
     * @param  list<string>  $names
     */
    private function timeoutsForPage(array $names): int
    {
        Http::fake(['*' => Http::failedConnection('timed out')]);

        foreach ($names as $name) {
            $this->getJson("/api/players/{$name}/skin")->assertStatus(503);
        }

        return count(Http::recorded());
    }

    public function test_an_outage_costs_one_timeout_for_a_page_of_heads(): void
    {
        $names = [];
        foreach (['a1', 'b2', 'c3', 'd4', 'e5'] as $i => $prefix) {
            $names[] = "Friend{$i}";
            $this->playerWithSkin("Friend{$i}", $prefix.str_repeat('0', 62));
        }

        $this->assertSame(1, $this->timeoutsForPage($names), 'timeouts waited for a page of 5 heads with different skins');
    }

    public function test_one_texture_costs_one_timeout(): void
    {
        // Five players without a skin: all Steve, one texture.
        $names = [];
        foreach (range(0, 4) as $i) {
            $names[] = "Friend{$i}";
            Account::factory()->create(['display_name' => "Friend{$i}"]);
        }

        $this->assertSame(1, $this->timeoutsForPage($names));
    }

    /** A browser asks for a whole page of heads together: each request starts while the earlier ones still wait, and each holds a PHP worker. */
    public function test_heads_asked_at_once_leave_workers_for_the_other_requests(): void
    {
        config(['cache.default' => 'database']);
        $names = [];
        foreach (range(10, 39) as $i) {
            $this->playerWithSkin($names[] = "Friend{$i}", $i.str_repeat('0', 62));
        }
        $waiting = $mostWaiting = 0;
        Http::fake(function () use (&$names, &$waiting, &$mostWaiting) {
            $mostWaiting = max($mostWaiting, ++$waiting);
            while ($names !== []) {
                $this->getJson('/api/players/'.array_shift($names).'/skin');
            }
            $waiting--;

            throw new ConnectionException('timed out');
        });

        $this->getJson('/api/players/'.array_shift($names).'/skin')->assertServiceUnavailable();

        $this->assertSame(8, $mostWaiting, 'PHP workers waiting for Mojang at once, of the 16 the server has');
    }

    public function test_mojang_is_left_alone_for_a_minute_after_an_outage_then_a_texture_is_kept_for_good(): void
    {
        $this->travelTo(CarbonImmutable::parse('2026-11-13 12:00:00', 'UTC'));
        Account::factory()->create(['display_name' => 'PatrikT']);
        $asked = 0;
        $down = true;
        Http::fake(function () use (&$asked, &$down) {
            $asked++;

            if ($down) {
                throw new ConnectionException('timed out');
            }

            return Http::response("\x89PNG\r\n\x1a\n\x00\x00\x00\x0dIHDR\x00\x00\x00\x40\x00\x00\x00\x40\x08\x06\x00\x00\x00");
        });

        $this->getJson('/api/players/PatrikT/skin')->assertServiceUnavailable();
        $down = false;
        $this->travel(59)->seconds();
        $this->getJson('/api/players/PatrikT/skin')->assertServiceUnavailable();
        $this->assertSame(1, $asked, 'asked again within the minute');

        $this->travel(2)->seconds();
        $this->get('/api/players/PatrikT/skin')->assertOk();
        $this->travel(30)->days();
        $this->get('/api/players/PatrikT/skin')->assertOk();
        $this->assertSame(2, $asked, 'a stored texture was downloaded again');
    }
}
