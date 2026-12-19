<?php

namespace Tests\Feature\Http\Controllers\Auth;

use App\Actions\StartRegistration;
use App\Notifications\RegistrationCodeNotification;
use App\Providers\RateLimitServiceProvider;
use Illuminate\Cache\RateLimiter as CacheRateLimiter;
use Illuminate\Contracts\Cache\LockTimeoutException;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Notifications\AnonymousNotifiable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\RateLimiter;
use Tests\TestCase;

/**
 * The first registrations of an inbox arrive together (production's cache
 * store, database). The interleaving in which Laravel's own limiter let 18
 * mails through instead of 10, forced: A creates the counter; B, seeing it there
 * at 0, counts first and gets 1, so RateLimiter::increment() takes the counter
 * for a stale one and is about to write 1 over it; eight others count
 * meanwhile; B's write then forgets them.
 */
class RegistrationMailCapAtOnceTest extends TestCase
{
    use LazilyRefreshDatabase;

    private const EMAIL = 'victim@example.com';

    private int $players = 0;

    protected function setUp(): void
    {
        parent::setUp();
        config(['cache.default' => 'database']);
        // The limiter was built on phpunit's array store at boot: build it again on the database one.
        $this->app->forgetInstance(CacheRateLimiter::class);
        RateLimiter::clearResolvedInstances();
        (new RateLimitServiceProvider($this->app))->boot();
        RateLimiter::hit('store-check');
        $this->assertDatabaseCount('cache', 2);
        Notification::fake();
    }

    private function registerFromAnotherClient(): void
    {
        $n = ++$this->players;
        $this->withServerVariables(['REMOTE_ADDR' => '198.51.100.'.$n])->postJson('/api/auth/register', [
            'display_name' => 'Jatekos'.$n,
            'email' => self::EMAIL,
            'password' => 'titkos-jelszo',
            'password_confirmation' => 'titkos-jelszo',
            'terms' => true,
            'age_confirmed' => true,
        ]);
    }

    /** The other side of the race: another worker's request, from the action on. */
    private function anotherWorker(): void
    {
        $n = ++$this->players;

        try {
            app(StartRegistration::class)->handle('Jatekos'.$n, self::EMAIL, 'titkos-jelszo', null, '198.51.100.'.$n);
        } catch (LockTimeoutException) {
            // With the count behind a lock this worker has to wait for the first one: no interleaving.
        }
    }

    private function mails(): int
    {
        return Notification::sent(new AnonymousNotifiable, RegistrationCodeNotification::class)->count();
    }

    public function test_registrations_sent_at_once_stay_within_the_inbox_cap(): void
    {
        $stage = 0;
        DB::connection()->beforeExecuting(function (string $sql, array $bindings) use (&$stage): void {
            $counter = array_filter($bindings, fn (mixed $value): bool => is_string($value) && str_ends_with($value, 'registration-mail-address:'.sha1(self::EMAIL)));

            if ($counter === []) {
                return;
            }

            if ($stage === 0 && str_contains($sql, 'for update')) {
                $stage = 1;
                $this->anotherWorker();
            } elseif ($stage === 1 && str_contains($sql, 'on duplicate key update')) {
                $stage = 2;
                foreach (range(1, 8) as $ignored) {
                    $this->anotherWorker();
                }
            }
        });

        foreach (range(1, 20) as $ignored) {
            $this->registerFromAnotherClient();
        }

        $this->assertLessThanOrEqual(10, $this->mails(), 'One inbox got more codes than its hourly cap.');
    }

    public function test_registrations_sent_one_by_one_get_the_inbox_cap(): void
    {
        foreach (range(1, 30) as $ignored) {
            $this->registerFromAnotherClient();
        }

        $this->assertSame(10, $this->mails());
    }
}
