<?php

namespace Tests\Feature\Http\Controllers\Auth;

use App\Models\Account;
use App\Notifications\PasswordResetCodeNotification;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

/**
 * The wrong 2FA codes of a thief must not keep the account's owner from the password reset, the one
 * way back in.
 */
class ResetHasItsOwnTwoFactorGuessesTest extends TestCase
{
    use LazilyRefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Notification::fake();
    }

    private function account(): Account
    {
        $account = Account::factory()->withPassword('regi-jelszo')->create(['display_name' => 'PatrikT', 'email' => 'patrik@example.com']);
        $this->enableTwoFactor($account);

        return $account->refresh();
    }

    /** @param array<string, string> $from */
    private function passwordStep(array $from): string
    {
        $this->asBrowserWithSession('')->postJson('/api/auth/login', ['username' => 'PatrikT', 'password' => 'regi-jelszo'], $from)->assertAccepted();

        return $this->lastSessionId();
    }

    /** The owner, from another machine: mail code, then the new password with the app's right code. */
    private function ownerResets(): int
    {
        $owner = self::FROM_WEBSITE + ['X-Forwarded-For' => '198.51.100.7'];
        $this->asBrowserWithSession('')->postJson('/api/auth/password/forgot', ['email' => 'patrik@example.com'], $owner)->assertAccepted();
        $code = null;
        Notification::assertSentOnDemand(PasswordResetCodeNotification::class, function (PasswordResetCodeNotification $sent) use (&$code): bool {
            $code = $sent->code;

            return true;
        });
        $this->asBrowserWithSession('')->postJson('/api/auth/password/forgot/verify', ['email' => 'patrik@example.com', 'code' => $code], $owner)->assertOk();

        return $this->asBrowserWithSession($this->lastSessionId())->postJson('/api/auth/password/reset', [
            'password' => 'uj-titkos-jelszo',
            'password_confirmation' => 'uj-titkos-jelszo',
            'two_factor_code' => $this->totp(),
        ], $owner)->getStatusCode();
    }

    public function test_wrong_codes_at_the_login_leave_the_reset_open(): void
    {
        $this->account();
        $thief = self::FROM_WEBSITE + ['X-Forwarded-For' => '203.0.113.1'];
        $session = $this->passwordStep($thief);
        for ($i = 0; $i < 10; $i++) {
            $this->asBrowserWithSession($session)->postJson('/api/auth/login/two-factor', ['code' => $this->totp(50)], $thief)->assertUnprocessable();
        }

        $this->assertSame(200, $this->ownerResets(), 'ten wrong codes of a thief closed the password reset of the owner');
    }

    public function test_wrong_codes_in_a_stolen_session_leave_the_reset_open(): void
    {
        $this->account();
        // The owner's own login; the thief copied its cookie.
        $session = $this->passwordStep(self::FROM_WEBSITE);
        $this->asBrowserWithSession($session)->postJson('/api/auth/login/two-factor', ['code' => $this->totp(-1)], self::FROM_WEBSITE)->assertOk();
        $session = $this->lastSessionId();
        $thief = self::FROM_WEBSITE + ['X-Forwarded-For' => '203.0.113.1'];
        for ($i = 0; $i < 10; $i++) {
            $this->asBrowserWithSession($session)->postJson('/api/auth/two-factor/disable', ['code' => $this->totp(50)], $thief)->assertUnprocessable();
        }

        $this->assertSame(200, $this->ownerResets(), 'ten wrong codes on a stolen session closed the password reset of the owner');
    }

    public function test_without_wrong_codes_the_reset_works(): void
    {
        $this->account();

        $this->assertSame(200, $this->ownerResets());
    }
}
