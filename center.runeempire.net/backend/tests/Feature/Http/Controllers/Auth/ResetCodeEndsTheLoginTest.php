<?php

namespace Tests\Feature\Http\Controllers\Auth;

use App\Models\Account;
use App\Models\PasswordResetCode;
use App\Support\RegistrationCode;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Tests\TestCase;

/**
 * A logged-in player verifies a reset code (allowed), then logs out instead of finishing. The logout
 * must end the login: the cookie the browser had before the code step must not stay logged in.
 */
class ResetCodeEndsTheLoginTest extends TestCase
{
    use LazilyRefreshDatabase;

    private function nameOfOldCookieAfterLogout(bool $verifiesACode): ?string
    {
        $account = Account::factory()->withPassword('regi-jelszo')->create(['display_name' => 'PatrikT', 'email' => 'patrik@example.com']);
        $this->postJson('/api/auth/login', ['username' => 'PatrikT', 'password' => 'regi-jelszo'], self::FROM_WEBSITE)->assertOk();
        $copied = $this->lastSessionId();

        if ($verifiesACode) {
            PasswordResetCode::create(['account_id' => $account->id, 'code_hash' => RegistrationCode::hash('123456'), 'expires_at' => now()->addMinutes(15)]);
            $this->asBrowserWithSession($copied)->postJson('/api/auth/password/forgot/verify', ['email' => 'patrik@example.com', 'code' => '123456'], self::FROM_WEBSITE)->assertOk();
        }

        $this->asBrowserWithSession($this->lastSessionId())->postJson('/api/auth/logout', [], self::FROM_WEBSITE); // 401 when the code step already ended the login

        return $this->asBrowserWithSession($copied)->getJson('/api/auth/me', self::FROM_WEBSITE)->json('data.username');
    }

    public function test_the_old_cookie_is_logged_out(): void
    {
        $this->assertNull($this->nameOfOldCookieAfterLogout(verifiesACode: true), 'the cookie copied before the code step is still logged in after the logout');
    }

    public function test_a_plain_logout_ends_the_cookie(): void
    {
        $this->assertNull($this->nameOfOldCookieAfterLogout(verifiesACode: false));
    }

    /** Whoever copied the cookie types the code of an account of their own into that session. */
    private function nameInTheOtherSessionAfterTheLogout(bool $verifiesOwnCode): ?string
    {
        Account::factory()->withPassword('regi-jelszo')->create(['display_name' => 'PatrikT', 'email' => 'patrik@example.com']);
        $other = Account::factory()->withPassword('masik-jelszo')->create(['display_name' => 'Masik', 'email' => 'masik@example.com']);
        $this->postJson('/api/auth/login', ['username' => 'PatrikT', 'password' => 'regi-jelszo'], self::FROM_WEBSITE)->assertOk();
        $own = $this->lastSessionId();
        $second = $own;

        if ($verifiesOwnCode) {
            PasswordResetCode::create(['account_id' => $other->id, 'code_hash' => RegistrationCode::hash('123456'), 'expires_at' => now()->addMinutes(15)]);
            $this->asBrowserWithSession($own)->postJson('/api/auth/password/forgot/verify', ['email' => 'masik@example.com', 'code' => '123456'], self::FROM_WEBSITE)->assertOk();
            $second = $this->lastSessionId();
            $this->assertNotSame($own, $second);
        }

        // The player logs out (401 when the code step already ended the login).
        $this->asBrowserWithSession($own)->postJson('/api/auth/logout', [], self::FROM_WEBSITE);

        return $this->asBrowserWithSession($second)->getJson('/api/auth/me', self::FROM_WEBSITE)->json('data.username');
    }

    public function test_the_code_step_makes_no_second_logged_in_session(): void
    {
        $this->assertNull($this->nameInTheOtherSessionAfterTheLogout(true), 'the session made by the code step is still logged in after the logout');
    }

    public function test_a_logout_without_the_code_step(): void
    {
        $this->assertNull($this->nameInTheOtherSessionAfterTheLogout(false));
    }
}
