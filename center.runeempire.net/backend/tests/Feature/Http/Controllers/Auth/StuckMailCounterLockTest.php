<?php

namespace Tests\Feature\Http\Controllers\Auth;

use App\Notifications\RegistrationCodeNotification;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Notifications\AnonymousNotifiable;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

/**
 * The lock around an inbox's mail count is stuck (a worker killed while it held it): the registration fails
 * before any mail goes out. Once the lock is free, the player's next try must get a code, not "a code was
 * sent to you". Cache and locks in the database, as in production.
 */
class StuckMailCounterLockTest extends TestCase
{
    use LazilyRefreshDatabase;

    private mixed $saved = null;

    protected function setUp(): void
    {
        $this->saved = $_SERVER['CACHE_STORE'] ?? null;
        $_SERVER['CACHE_STORE'] = 'database';
        parent::setUp();
        $this->assertSame('database', config('cache.default'));
        // Migrates now (the first query does): it takes longer than the lock below lives.
        $this->assertDatabaseCount('cache_locks', 0);
        Notification::fake();
    }

    protected function tearDown(): void
    {
        parent::tearDown();
        $_SERVER['CACHE_STORE'] = $this->saved;
    }

    private function register(): int
    {
        return $this->postJson('/api/auth/register', [
            'display_name' => 'PatrikT',
            'email' => 'patrik@example.com',
            'password' => 'titkos-jelszo',
            'password_confirmation' => 'titkos-jelszo',
            'terms' => true,
            'age_confirmed' => true,
        ])->getStatusCode();
    }

    private function mails(): int
    {
        return Notification::sent(new AnonymousNotifiable, RegistrationCodeNotification::class)->count();
    }

    public function test_a_stuck_lock_does_not_cost_the_next_try(): void
    {
        $lock = Cache::lock('registration-mail-address:'.sha1('patrik@example.com').':lock', 10);
        $this->assertTrue($lock->get());
        $this->assertSame(503, $this->register());
        $this->assertSame(0, $this->mails());
        $lock->release();

        $this->assertSame([202, 1], [$this->register(), $this->mails()], 'no mail went out, yet the next try was refused as if one had');
    }

    public function test_a_free_lock_mails_at_once(): void
    {
        $this->assertSame([202, 1], [$this->register(), $this->mails()]);
    }
}
