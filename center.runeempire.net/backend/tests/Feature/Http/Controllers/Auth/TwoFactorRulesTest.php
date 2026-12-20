<?php

namespace Tests\Feature\Http\Controllers\Auth;

use App\Actions\CheckTwoFactorCode;
use App\Models\Account;
use App\Models\PasswordResetCode;
use App\Support\RegistrationCode;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * Rules of the 2FA login that no other test holds: a code works once (for how long, and that typing it again
 * costs no guess), the login ends an open reset permission, and the settings' limit belongs to the account.
 */
class TwoFactorRulesTest extends TestCase
{
    use LazilyRefreshDatabase;

    private Account $account;

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(now()->setTimestamp(intdiv(time(), 30) * 30));
        $this->account = Account::factory()->withPassword('titkos-jelszo')->create(['display_name' => 'PatrikT', 'email' => 'patrik@example.com']);
        $this->enableTwoFactor($this->account);
    }

    private function logInWith(string $code): TestResponse
    {
        $this->asBrowserWithSession('')->postJson('/api/auth/login', ['username' => 'PatrikT', 'password' => 'titkos-jelszo'], self::FROM_WEBSITE)->assertAccepted();

        return $this->asBrowserWithSession($this->lastSessionId())->postJson('/api/auth/login/two-factor', ['code' => $code], self::FROM_WEBSITE);
    }

    public function test_a_used_code_typed_again_costs_no_guess(): void
    {
        config(['rate_limits.two_factor_guesses.per_hour' => 2]);
        $code = $this->totp();
        $this->logInWith($code)->assertOk();

        for ($i = 0; $i < 3; $i++) {
            $this->logInWith($code)->assertUnprocessable()->assertJsonValidationErrors(['code' => CheckTwoFactorCode::USED_CODE]);
        }

        $this->logInWith($this->totp(1))->assertOk();
    }

    /** A phone whose clock is half a minute fast: its code still matches 89 seconds later. */
    public function test_a_used_code_is_refused_for_as_long_as_it_matches(): void
    {
        $code = $this->totp(1);
        $this->logInWith($code)->assertOk();

        $this->travel(89)->seconds();
        $this->logInWith($code)->assertUnprocessable()->assertJsonValidationErrors(['code' => CheckTwoFactorCode::USED_CODE]);
    }

    public function test_the_login_with_a_code_ends_the_reset_permission(): void
    {
        PasswordResetCode::create(['account_id' => $this->account->id, 'code_hash' => RegistrationCode::hash('123456'), 'expires_at' => now()->addMinutes(15)]);
        $this->asBrowserWithSession('')->postJson('/api/auth/password/forgot/verify', ['email' => 'patrik@example.com', 'code' => '123456'], self::FROM_WEBSITE)->assertOk();
        $this->asBrowserWithSession($this->lastSessionId())->postJson('/api/auth/login', ['username' => 'PatrikT', 'password' => 'titkos-jelszo'], self::FROM_WEBSITE)->assertAccepted();
        $this->asBrowserWithSession($this->lastSessionId())->postJson('/api/auth/login/two-factor', ['code' => $this->totp()], self::FROM_WEBSITE)->assertOk();

        $this->asBrowserWithSession($this->lastSessionId())->postJson('/api/auth/password/reset', [
            'password' => 'uj-titkos-jelszo', 'password_confirmation' => 'uj-titkos-jelszo', 'two_factor_code' => $this->totp(1),
        ], self::FROM_WEBSITE)->assertUnprocessable()->assertJsonPath('code', 'auth.reset_expired');
    }

    public function test_the_settings_limit_belongs_to_the_account_not_the_ip(): void
    {
        config(['rate_limits.two_factor.per_minute' => 1]);
        $setup = fn (Account $account): TestResponse => $this->asBrowserWithSession('')->actingAs($account, 'web')->postJson('/api/auth/two-factor/setup', [], self::FROM_WEBSITE);
        $first = Account::factory()->create(['display_name' => 'Elso']);

        $setup($first)->assertOk();
        $setup($first)->assertTooManyRequests();
        $setup(Account::factory()->create(['display_name' => 'Masodik']))->assertOk();
    }
}
