<?php

namespace Tests\Feature\Http\Controllers\Auth;

use App\Models\Account;
use App\Models\PasswordResetCode;
use App\Models\PendingRegistration;
use App\Support\RegistrationCode;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

/**
 * A reset code of one account was verified in this browser, then a new account is registered there. Like the two
 * logins, the registration's login must end the open permission: whoever holds this session's cookie could
 * otherwise set the first account's password, without its mailbox.
 */
class RegistrationEndsTheResetPermissionTest extends TestCase
{
    use LazilyRefreshDatabase;

    private function foreignPasswordWasSet(bool $verifiesAResetCode): bool
    {
        $first = Account::factory()->withPassword('regi-jelszo')->create(['display_name' => 'Elso', 'email' => 'elso@example.com']);
        $this->getJson('/api/auth/me', self::FROM_WEBSITE)->assertOk();

        if ($verifiesAResetCode) {
            PasswordResetCode::create(['account_id' => $first->id, 'code_hash' => RegistrationCode::hash('123456'), 'expires_at' => now()->addMinutes(15)]);
            $this->asBrowserWithSession($this->lastSessionId())->postJson('/api/auth/password/forgot/verify', ['email' => 'elso@example.com', 'code' => '123456'], self::FROM_WEBSITE)->assertOk();
        }

        PendingRegistration::factory()->withCode('654321')->create(['username' => 'masodik', 'display_name' => 'Masodik', 'email' => 'masodik@example.com']);
        $this->asBrowserWithSession($this->lastSessionId())->postJson('/api/auth/register/verify', ['email' => 'masodik@example.com', 'code' => '654321'], self::FROM_WEBSITE)->assertCreated();
        $loggedIn = $this->lastSessionId();
        $this->asBrowserWithSession($loggedIn)->getJson('/api/auth/me', self::FROM_WEBSITE)->assertJsonPath('data.username', 'masodik');

        $this->asBrowserWithSession($loggedIn)->postJson('/api/auth/password/reset', ['password' => 'a-tolvaj-jelszava', 'password_confirmation' => 'a-tolvaj-jelszava'], self::FROM_WEBSITE);

        return Hash::check('a-tolvaj-jelszava', $first->fresh()->password_hash);
    }

    public function test_a_new_account_cannot_use_another_accounts_reset(): void
    {
        $this->assertFalse($this->foreignPasswordWasSet(verifiesAResetCode: true), 'the session logged in as the new account set the other account\'s password');
    }

    public function test_a_new_account_has_no_reset_permission(): void
    {
        $this->assertFalse($this->foreignPasswordWasSet(verifiesAResetCode: false));
    }
}
