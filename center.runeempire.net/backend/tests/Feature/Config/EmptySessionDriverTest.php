<?php

namespace Tests\Feature\Config;

use Illuminate\Session\SessionManager;
use Tests\TestCase;

/** `SESSION_DRIVER=` left empty in .env: env() gives '', not the default, and no session can be started. */
class EmptySessionDriverTest extends TestCase
{
    private function meWithDriverLine(string $line): int
    {
        $config = $this->configWith('session.php', ['SESSION_DRIVER' => $line]);

        // No Redis in the test: the default driver only has to be a real one.
        config(['session.driver' => $config['driver'] === 'redis' ? 'array' : $config['driver'], 'session.block' => false]);
        $this->app->forgetInstance('session');
        $this->app->forgetInstance(SessionManager::class);

        try {
            return $this->getJson('/api/auth/me', self::FROM_WEBSITE)->getStatusCode();
        } catch (\ArgumentCountError) {
            return 500; // rendering the error starts the session driver too, so not even the JSON error body is made
        }
    }

    public function test_an_empty_line_falls_back_to_redis(): void
    {
        $this->assertSame(200, $this->meWithDriverLine(''), 'GET /api/auth/me with an empty SESSION_DRIVER line');
    }

    public function test_a_filled_in_line_works(): void
    {
        $this->assertSame(200, $this->meWithDriverLine('redis'));
    }
}
