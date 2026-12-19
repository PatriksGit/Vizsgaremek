<?php

namespace Tests\Feature\Http\Controllers\Auth;

use App\Models\Account;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * The hourly budget of wrong 2FA codes also holds for guesses sent at once. Cache in the database, as
 * in production. Each request is held right after its first query on the budget's counter until the
 * next one has finished.
 */
class TwoFactorGuessesAtOnceTest extends TestCase
{
    use LazilyRefreshDatabase;

    private const BUDGET = 3;

    private const GUESSES = 8;

    private mixed $savedStore;

    protected function setUp(): void
    {
        $this->savedStore = $_SERVER['CACHE_STORE'] ?? null;
        $_SERVER['CACHE_STORE'] = 'database';
        parent::setUp();
        config(['rate_limits.two_factor_guesses.per_hour' => self::BUDGET]);
    }

    protected function tearDown(): void
    {
        parent::tearDown();
        $_SERVER['CACHE_STORE'] = $this->savedStore;
    }

    /** One wrong code on the session whose password checked out; returns whether the code was checked. */
    private function guess(): bool
    {
        $response = $this->postJson('/api/auth/login/two-factor', ['code' => $this->totp(50)], self::FROM_WEBSITE);
        $this->assertContains($response->json('code'), ['validation_failed', 'auth.two_factor_guesses_spent']);

        return $response->json('code') === 'validation_failed';
    }

    private function passwordStep(): Account
    {
        $this->assertSame('database', config('cache.default'));
        $account = Account::factory()->withPassword('titkos-jelszo')->create(['display_name' => 'PatrikT']);
        $this->enableTwoFactor($account);
        $this->postJson('/api/auth/login', ['username' => 'PatrikT', 'password' => 'titkos-jelszo'], self::FROM_WEBSITE)->assertAccepted();

        return $account;
    }

    public function test_codes_sent_at_once_stay_within_the_budget(): void
    {
        $account = $this->passwordStep();
        $sent = 1;
        $checked = 0;
        DB::listen(function (QueryExecuted $query) use ($account, &$sent, &$checked): void {
            if ($sent < self::GUESSES && str_contains(implode('|', $query->bindings), "two-factor-guess:{$account->id}")) {
                $sent++;
                $checked += (int) $this->guess();
            }
        });

        $checked += (int) $this->guess();

        $this->assertSame(self::GUESSES, $sent);
        $this->assertLessThanOrEqual(self::BUDGET, $checked, "{$checked} codes were checked with a budget of ".self::BUDGET);
    }

    public function test_codes_sent_one_by_one_use_up_the_budget(): void
    {
        $this->passwordStep();
        $checked = 0;
        for ($i = 0; $i < self::GUESSES; $i++) {
            $checked += (int) $this->guess();
        }

        $this->assertSame(self::BUDGET, $checked);
    }
}
