<?php

namespace Tests\Feature\Http\Controllers\Auth;

use App\Models\Account;
use App\Models\PasswordResetCode;
use App\Support\RegistrationCode;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Tests\TestCase;

/**
 * A guest verifies a reset code, then remembers the password and logs in. The permission to set a new
 * password without the old one must not ride on into the logged-in session, where a copied cookie or an
 * open browser could use it.
 */
class LoginEndsTheResetPermissionTest extends TestCase
{
    use LazilyRefreshDatabase;

    /** The status of a reset in the logged-in session, which never gave the current password for it. */
    private function resetAfterLogin(bool $verifiesACode): int
    {
        $account = Account::factory()->withPassword('regi-jelszo')->create(['display_name' => 'PatrikT', 'email' => 'patrik@example.com']);
        $this->getJson('/api/auth/me', self::FROM_WEBSITE)->assertOk();

        if ($verifiesACode) {
            PasswordResetCode::create(['account_id' => $account->id, 'code_hash' => RegistrationCode::hash('123456'), 'expires_at' => now()->addMinutes(15)]);
            $this->asBrowserWithSession($this->lastSessionId())->postJson('/api/auth/password/forgot/verify', ['email' => 'patrik@example.com', 'code' => '123456'], self::FROM_WEBSITE)->assertOk();
        }

        $this->asBrowserWithSession($this->lastSessionId())->postJson('/api/auth/login', ['username' => 'PatrikT', 'password' => 'regi-jelszo'], self::FROM_WEBSITE)->assertOk();

        return $this->asBrowserWithSession($this->lastSessionId())->postJson('/api/auth/password/reset', [
            'password' => 'a-tolvaj-jelszava',
            'password_confirmation' => 'a-tolvaj-jelszava',
        ], self::FROM_WEBSITE)->getStatusCode();
    }

    public function test_a_login_ends_the_reset_permission(): void
    {
        $this->assertSame(422, $this->resetAfterLogin(verifiesACode: true), 'the logged-in session set a new password without the current one');
    }

    public function test_a_login_alone_cannot_reset(): void
    {
        $this->assertSame(422, $this->resetAfterLogin(verifiesACode: false));
    }
}
