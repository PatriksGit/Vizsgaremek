<?php

namespace Tests\Feature\Config;

use App\Models\Account;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * Review 2026-11-16, PLATFORM-2: a mistyped DB_GLOBAL_CLOCK_TIMEZONE in .env breaks every answer
 * that carries an account (login, /api/auth/me), instead of falling back like
 * RUNEACTIVITY_TIMEZONE does.
 */
class GlobalClockTimezoneFallbackTest extends TestCase
{
    use LazilyRefreshDatabase;

    private function loginWithClockTimezoneLine(string $value): TestResponse
    {
        Exceptions::fake();
        config(['app.debug' => false]);
        config(['database.connections.global.clock_timezone' => $this->configWith('database.php', ['DB_GLOBAL_CLOCK_TIMEZONE' => $value])['connections']['global']['clock_timezone']]);
        Account::factory()->withPassword('titkos-jelszo')->create(['display_name' => 'PatrikT']);

        return $this->postJson('/api/auth/login', ['username' => 'PatrikT', 'password' => 'titkos-jelszo'], self::FROM_WEBSITE);
    }

    public function test_a_mistyped_clock_zone_still_lets_players_log_in(): void
    {
        $response = $this->loginWithClockTimezoneLine('Europe/Budapset');

        $this->assertSame(200, $response->getStatusCode(), 'login with the right password, DB_GLOBAL_CLOCK_TIMEZONE=Europe/Budapset: '.$response->getContent());
        $response->assertJsonPath('data.username', 'patrikt');
    }

    public function test_the_usual_clock_zone_lets_players_log_in(): void
    {
        $response = $this->loginWithClockTimezoneLine('Europe/Budapest');

        $this->assertSame(200, $response->getStatusCode(), 'login with the right password, DB_GLOBAL_CLOCK_TIMEZONE=Europe/Budapest: '.$response->getContent());
        $response->assertJsonPath('data.username', 'patrikt');
    }
}
