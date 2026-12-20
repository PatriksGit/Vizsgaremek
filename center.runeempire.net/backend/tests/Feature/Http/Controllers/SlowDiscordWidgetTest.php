<?php

namespace Tests\Feature\Http\Controllers;

use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/**
 * The Discord card is public. While one visitor's fetch is under way (up to 5 s when Discord hangs), every
 * other visitor must get the last answer, not start the same fetch and hold a PHP worker for as long.
 * The cache is the production one (the database).
 */
class SlowDiscordWidgetTest extends TestCase
{
    use LazilyRefreshDatabase;

    private int $fetches = 0;

    private int $othersMeanwhile = 0;

    /** @var list<int> the answers the others got while the first fetch was under way */
    private array $statuses = [];

    protected function setUp(): void
    {
        parent::setUp();

        config(['cache.default' => 'database', 'discord.guild_id' => '1512369732668362842']);
        Http::preventStrayRequests();
        Http::fake(function () {
            $this->fetches++;
            while ($this->othersMeanwhile > 0) {
                $this->othersMeanwhile--;
                $this->statuses[] = $this->getJson('/api/discord-widget')->status();
            }

            return Http::response(['presence_count' => 3, 'channels' => [], 'members' => []]);
        });
    }

    public function test_visitors_during_a_fetch_do_not_ask_discord_again(): void
    {
        $this->getJson('/api/discord-widget')->assertOk();
        $this->travel(61)->seconds();
        $this->fetches = 0;
        $this->othersMeanwhile = 10;

        $this->getJson('/api/discord-widget')->assertOk();

        $this->assertSame(1, $this->fetches, 'fetches of Discord (each up to 5 s of a PHP worker) for one expired answer');
        $this->assertSame(array_fill(0, 10, 200), $this->statuses, 'the visitors meanwhile get the last answer');
    }

    public function test_after_the_fetch_the_answer_is_reused(): void
    {
        $this->getJson('/api/discord-widget')->assertOk();
        $this->getJson('/api/discord-widget')->assertOk()->assertJsonPath('data.presence_count', 3);

        $this->assertSame(1, $this->fetches);
        $this->assertTrue(Cache::has('discord-widget:1512369732668362842'));
    }
}
