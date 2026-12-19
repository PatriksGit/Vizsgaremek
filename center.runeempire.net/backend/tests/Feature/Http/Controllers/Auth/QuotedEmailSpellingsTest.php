<?php

namespace Tests\Feature\Http\Controllers\Auth;

use App\Notifications\RegistrationCodeNotification;
use App\Providers\RateLimitServiceProvider;
use Illuminate\Cache\RateLimiter as CacheRateLimiter;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Notifications\AnonymousNotifiable;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\RateLimiter;
use Tests\TestCase;

/**
 * RFC 5321 4.1.2: "victim", "v\ictim" (quoted) and victim are the same mailbox,
 * so quoted spellings must not each get a mail cap of their own.
 */
class QuotedEmailSpellingsTest extends TestCase
{
    use LazilyRefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        // What production uses for the limits.
        config(['cache.default' => 'database']);
        // The limiter was built on phpunit's array store at boot: build it again on the database one.
        $this->app->forgetInstance(CacheRateLimiter::class);
        RateLimiter::clearResolvedInstances();
        (new RateLimitServiceProvider($this->app))->boot();
        RateLimiter::hit('store-check');
        $this->assertDatabaseCount('cache', 2);
    }

    /**
     * @param  list<string>  $addresses
     */
    private function mailsSentTo(array $addresses): int
    {
        Notification::fake();

        foreach ($addresses as $index => $address) {
            $this->withServerVariables(['REMOTE_ADDR' => '198.51.100.'.$index])->postJson('/api/auth/register', [
                'display_name' => 'Jatekos'.$index,
                'email' => $address,
                'password' => 'titkos-jelszo',
                'password_confirmation' => 'titkos-jelszo',
                'terms' => true,
                'age_confirmed' => true,
            ]);
        }

        return Notification::sentNotifications() === [] ? 0 : count(Notification::sent(new AnonymousNotifiable, RegistrationCodeNotification::class));
    }

    public function test_quoted_spellings_do_not_get_past_the_inbox_cap(): void
    {
        $addresses = ['victim@example.com'];
        // Backslashes in front of the letters: up to 64 spellings of one mailbox, 24 of them here.
        for ($mask = 0; $mask < 24; $mask++) {
            $local = '';
            foreach (str_split('victim') as $i => $letter) {
                $local .= ($mask >> $i & 1 ? '\\' : '').$letter;
            }
            $addresses[] = '"'.$local.'"@example.com';
        }

        $this->assertLessThanOrEqual(10, $this->mailsSentTo($addresses), 'One inbox got more codes than its hourly cap.');
    }

    public function test_one_spelling_gets_the_hourly_cap(): void
    {
        $this->assertSame(10, $this->mailsSentTo(array_fill(0, 25, 'victim@example.com')));
    }
}
