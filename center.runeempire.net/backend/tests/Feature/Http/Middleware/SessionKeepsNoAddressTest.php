<?php

namespace Tests\Feature\Http\Middleware;

use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Tests\TestCase;

/**
 * Every guest request makes a session in the Redis that Pterodactyl and the game share, kept for two hours. The API
 * never redirects "back", so nothing of the asked address may be stored in it: a long one made it 20-40 times bigger.
 */
class SessionKeepsNoAddressTest extends TestCase
{
    use LazilyRefreshDatabase;

    /** The bytes a guest's session takes after asking the address. */
    private function sessionSize(string $uri): int
    {
        $this->get($uri, self::FROM_WEBSITE)->assertOk();
        $session = $this->app['session']->driver();
        $this->assertNotEmpty($session->token(), 'the guest still gets a session with its CSRF token');

        return strlen(serialize($session->all()));
    }

    public function test_a_long_address_does_not_grow_the_session(): void
    {
        $this->assertLessThan(500, $this->sessionSize('/api/auth/me?x='.str_repeat('a', 15000)));
    }

    public function test_a_plain_address_keeps_the_session_small(): void
    {
        $this->assertLessThan(500, $this->sessionSize('/api/auth/me'));
    }
}
