<?php

namespace Tests\Feature\Http\Controllers\Auth;

use App\Models\Account;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * The same as TwoFactorGuessesAtOnceTest for the failed logins of a name. Every guess comes from its
 * own IP, like a botnet's.
 */
class LoginFailuresAtOnceTest extends TestCase
{
    use LazilyRefreshDatabase;

    private const BUDGET = 3;

    private const GUESSES = 8;

    private mixed $savedStore;

    private int $ip = 0;

    protected function setUp(): void
    {
        $this->savedStore = $_SERVER['CACHE_STORE'] ?? null;
        $_SERVER['CACHE_STORE'] = 'database';
        parent::setUp();
        config(['rate_limits.login_failures.per_hour' => self::BUDGET]);
    }

    protected function tearDown(): void
    {
        parent::tearDown();
        $_SERVER['CACHE_STORE'] = $this->savedStore;
    }

    /** One wrong password; returns whether it was checked. */
    private function guess(): bool
    {
        $code = $this->postJson('/api/auth/login', ['username' => 'PatrikT', 'password' => 'rossz-jelszo'], self::FROM_WEBSITE + ['X-Forwarded-For' => '203.0.113.'.++$this->ip])->json('code');
        $this->assertContains($code, ['auth.invalid_credentials', 'auth.login_failures_spent']);

        return $code === 'auth.invalid_credentials';
    }

    public function test_passwords_sent_at_once_stay_within_the_budget(): void
    {
        Account::factory()->withPassword('titkos-jelszo')->create(['display_name' => 'PatrikT']);
        $sent = 1;
        $checked = 0;
        DB::listen(function (QueryExecuted $query) use (&$sent, &$checked): void {
            if ($sent < self::GUESSES && str_contains(implode('|', $query->bindings), 'login-failure:patrikt')) {
                $sent++;
                $checked += (int) $this->guess();
            }
        });

        $checked += (int) $this->guess();

        $this->assertSame(self::GUESSES, $sent);
        $this->assertLessThanOrEqual(self::BUDGET, $checked, "{$checked} passwords were checked with a budget of ".self::BUDGET);
    }

    public function test_passwords_sent_one_by_one_use_up_the_budget(): void
    {
        Account::factory()->withPassword('titkos-jelszo')->create(['display_name' => 'PatrikT']);
        $checked = 0;
        for ($i = 0; $i < self::GUESSES; $i++) {
            $checked += (int) $this->guess();
        }

        $this->assertSame(self::BUDGET, $checked);
    }
}
