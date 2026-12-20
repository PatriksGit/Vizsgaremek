<?php

namespace Tests\Feature\Http\Controllers\Auth;

use Illuminate\Contracts\Notifications\Dispatcher;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Testing\TestResponse;
use Symfony\Component\Mailer\Exception\TransportException;
use Tests\TestCase;

/**
 * The first registration mail fails, a later one goes out. Asking for another code is refused with the time to
 * wait: after that time a new code must go out.
 * Cache, limits and locks in the database, as in production; the cooldown is the production 600 s.
 */
class RegistrationWaitAfterAFailedMailTest extends TestCase
{
    use LazilyRefreshDatabase;

    private mixed $saved = null;

    protected function setUp(): void
    {
        $this->saved = $_SERVER['CACHE_STORE'] ?? null;
        $_SERVER['CACHE_STORE'] = 'database';
        parent::setUp();
        $this->assertSame('database', config('cache.default'));
        config(['rate_limits.registration_mail.cooldown_seconds' => 600]);
        $this->assertDatabaseCount('cache_locks', 0);
        Exceptions::fake();
    }

    protected function tearDown(): void
    {
        parent::tearDown();
        $_SERVER['CACHE_STORE'] = $this->saved;
    }

    private function register(string $name = 'PatrikT'): TestResponse
    {
        return $this->postJson('/api/auth/register', [
            'display_name' => $name,
            'email' => 'patrik@example.com',
            'password' => 'titkos-jelszo',
            'password_confirmation' => 'titkos-jelszo',
            'terms' => true,
            'age_confirmed' => true,
        ], self::FROM_WEBSITE);
    }

    private function refusedThenWaitsAsTold(bool $firstMailFails): int
    {
        $fails = $firstMailFails;
        $this->mock(Dispatcher::class)->shouldReceive('send')->andReturnUsing(function () use (&$fails): void {
            if ($fails) {
                throw new TransportException('SMTP down');
            }
        });

        if ($firstMailFails) {
            $this->register()->assertServiceUnavailable();
            $fails = false;
        }

        $this->travel(5)->minutes();
        $this->register()->assertAccepted();
        $this->travel(2)->minutes();
        $refused = $this->register()->assertTooManyRequests()->assertJsonPath('code', 'auth.code_recently_sent');
        $this->travel((int) $refused->headers->get('Retry-After') + 1)->seconds();

        return $this->register()->getStatusCode();
    }

    public function test_the_wait_told_after_a_failed_first_mail_is_enough(): void
    {
        $this->assertSame(202, $this->refusedThenWaitsAsTold(firstMailFails: true), 'the player waited as long as the answer said and is refused again');
    }

    public function test_the_wait_told_after_a_sent_first_mail_is_enough(): void
    {
        $this->assertSame(202, $this->refusedThenWaitsAsTold(firstMailFails: false));
    }
}
