<?php

namespace Tests\Feature\Http\Controllers\Auth;

use App\Models\PendingRegistration;
use App\Notifications\RegistrationCodeNotification;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Notifications\AnonymousNotifiable;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Support\Facades\Notification;
use Illuminate\Testing\TestResponse;
use RuntimeException;
use Tests\TestCase;

/**
 * The code is mailed, then the pending row cannot be written (the database fails at that moment): a 500. The next
 * try must bring a code that works, as the password reset does.
 * Cache, limits and locks in the database, as in production; the cooldown is the production 600 s.
 */
class RegistrationCodeNotStoredTest extends TestCase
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
        Notification::fake();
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

    private function statusOfTheMailedCodeAfterARetry(bool $writeFails): int
    {
        $fails = $writeFails;
        PendingRegistration::creating(function () use (&$fails): void {
            if ($fails) {
                throw new RuntimeException('the database went away');
            }
        });

        $this->register()->assertStatus($writeFails ? 500 : 202);
        $fails = false;
        // Pressed again; refused by the cooldown, the page offers to type the mailed code.
        $this->asBrowserWithSession($this->lastSessionId())->register();
        $code = Notification::sent(new AnonymousNotifiable, RegistrationCodeNotification::class)->last()->code;

        return $this->asBrowserWithSession($this->lastSessionId())->postJson('/api/auth/register/verify', ['email' => 'patrik@example.com', 'code' => $code], self::FROM_WEBSITE)->getStatusCode();
    }

    public function test_a_code_that_could_not_be_stored_can_be_asked_for_again(): void
    {
        $this->assertSame(201, $this->statusOfTheMailedCodeAfterARetry(writeFails: true), 'the mailed code was never stored, and no new one is mailed');
    }

    public function test_a_stored_code_works(): void
    {
        $this->assertSame(201, $this->statusOfTheMailedCodeAfterARetry(writeFails: false));
    }
}
