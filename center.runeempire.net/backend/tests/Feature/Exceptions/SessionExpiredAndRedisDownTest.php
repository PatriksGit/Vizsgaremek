<?php

namespace Tests\Feature\Exceptions;

use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Session\TokenMismatchException;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

/**
 * The body of an expired session's error (an unreachable Redis: RedisOutageTest). ValidateCsrfToken skips
 * its check under phpunit, so the 419 is thrown the way it throws it.
 */
class SessionExpiredAndRedisDownTest extends TestCase
{
    use LazilyRefreshDatabase;

    private function csrfMismatch(): void
    {
        Route::middleware('api')->post('/api/test-419', fn () => throw new TokenMismatchException('CSRF token mismatch.'));
    }

    public function test_a_csrf_mismatch_is_session_expired(): void
    {
        config(['app.debug' => false]);
        $this->csrfMismatch();

        $this->postJson('/api/test-419')
            ->assertStatus(419)
            ->assertExactJson(['message' => 'A munkamenet lejárt. Frissítsd az oldalt, és próbáld újra.', 'code' => 'session_expired']);
    }

    public function test_a_csrf_mismatch_is_session_expired_in_debug_mode(): void
    {
        config(['app.debug' => true]);
        $this->csrfMismatch();

        $this->postJson('/api/test-419')
            ->assertStatus(419)
            ->assertJsonPath('code', 'session_expired')
            ->assertJsonPath('message', 'A munkamenet lejárt. Frissítsd az oldalt, és próbáld újra.');
    }

    public function test_a_csrf_mismatch_from_a_browser_form_is_json_too(): void
    {
        config(['app.debug' => false]);
        $this->csrfMismatch();

        $this->post('/api/test-419', [], ['Accept' => 'text/html'])
            ->assertStatus(419)
            ->assertExactJson(['message' => 'A munkamenet lejárt. Frissítsd az oldalt, és próbáld újra.', 'code' => 'session_expired']);
    }
}
