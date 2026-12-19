<?php

namespace Tests\Feature\Http\Controllers\Auth;

use App\Models\Account;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Tests\TestCase;

/**
 * A 2FA login waiting for its code was won with the old password; changing the password must end it
 * like every other session of the account.
 */
class PendingTwoFactorLoginTest extends TestCase
{
    use LazilyRefreshDatabase;

    private function pendingLoginOf(Account $account): string
    {
        $this->postJson('/api/auth/login', ['username' => $account->display_name, 'password' => 'regi-jelszo'], self::FROM_WEBSITE)->assertAccepted();

        return $this->lastSessionId();
    }

    private function account(): Account
    {
        $account = Account::factory()->withPassword('regi-jelszo')->create(['display_name' => 'PatrikT']);
        $this->enableTwoFactor($account);

        return $account->refresh();
    }

    public function test_a_password_change_ends_a_login_waiting_for_its_code(): void
    {
        $account = $this->account();
        $attacker = $this->pendingLoginOf($account);

        $this->asBrowserWithSession('owner');
        $this->actingAs($account, 'web')->putJson('/api/auth/password', [
            'current_password' => 'regi-jelszo',
            'password' => 'uj-titkos-jelszo',
            'password_confirmation' => 'uj-titkos-jelszo',
        ], self::FROM_WEBSITE)->assertNoContent();

        $this->asBrowserWithSession($attacker)->postJson('/api/auth/login/two-factor', ['code' => $this->totp()], self::FROM_WEBSITE);

        $this->assertNull(
            $this->asBrowserWithSession($this->lastSessionId())->getJson('/api/auth/me', self::FROM_WEBSITE)->json('data'),
            'the old password still logged in after the password change',
        );
    }

    public function test_without_a_password_change_the_code_finishes_the_login(): void
    {
        $pending = $this->pendingLoginOf($this->account());

        $this->asBrowserWithSession($pending)->postJson('/api/auth/login/two-factor', ['code' => $this->totp()], self::FROM_WEBSITE)->assertOk();

        $this->asBrowserWithSession($this->lastSessionId())->getJson('/api/auth/me', self::FROM_WEBSITE)->assertJsonPath('data.username', 'patrikt');
    }
}
