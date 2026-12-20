<?php

namespace Tests\Feature\Http\Controllers\Auth;

use App\Actions\StartPasswordReset;
use App\Models\Account;
use App\Models\PasswordResetCode;
use App\Notifications\PasswordResetCodeNotification;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Notifications\AnonymousNotifiable;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

/**
 * The account's address lock is stuck (a worker killed while it held it; it lives 120 s). Every try mails the
 * player a code that is never stored.
 * Cache, limits and locks in the database, as in production; the cooldown is the production 600 s.
 */
class StuckAddressLockMailsNoCodeTest extends TestCase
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

    /** @return array{int, int} the mails sent and the codes stored after three tries */
    private function mailsAndStoredCodes(bool $stuck): array
    {
        $account = Account::factory()->create(['display_name' => 'PatrikT', 'email' => 'patrik@example.com']);

        if ($stuck) {
            $this->assertTrue(StartPasswordReset::addressLock($account->id)->get());
        }

        foreach (range(1, 3) as $ignored) {
            $this->postJson('/api/auth/password/forgot', ['email' => 'patrik@example.com'], self::FROM_WEBSITE);
        }

        return [Notification::sent(new AnonymousNotifiable, PasswordResetCodeNotification::class)->count(), PasswordResetCode::query()->count()];
    }

    public function test_no_code_is_mailed_while_the_address_lock_is_stuck(): void
    {
        $this->assertSame([0, 0], $this->mailsAndStoredCodes(stuck: true), 'codes were mailed that no one can use');
    }

    public function test_a_code_is_mailed_while_the_lock_is_free(): void
    {
        $this->assertSame([1, 1], $this->mailsAndStoredCodes(stuck: false));
    }
}
