<?php

namespace Tests\Feature\Http\Controllers\Auth;

use App\Models\Account;
use App\Models\PasswordResetCode;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * The attacker got one reset code out of the player (a fake "support" asking
 * for it). The player notices and changes the password at once: the code must be
 * worth nothing from then on.
 */
class LeakedResetCodeTest extends TestCase
{
    use LazilyRefreshDatabase;

    private Account $account;

    protected function setUp(): void
    {
        parent::setUp();
        $this->account = Account::factory()->withPassword('regi-jelszo')->create(['display_name' => 'PatrikT', 'email' => 'patrik@example.com']);
        PasswordResetCode::factory()->forAccount($this->account)->withCode('123456')->create();
    }

    private function freshBrowser(): void
    {
        $this->app['auth']->forgetGuards();
        $this->app['session']->driver()->flush();
        $this->defaultCookies = [];
    }

    private function attackerVerifiesTheCode(): TestResponse
    {
        $this->freshBrowser();

        return $this->postJson('/api/auth/password/forgot/verify', ['email' => 'patrik@example.com', 'code' => '123456'], self::FROM_WEBSITE);
    }

    private function playerChangesThePassword(): void
    {
        $this->freshBrowser();
        $this->postJson('/api/auth/login', ['username' => 'PatrikT', 'password' => 'regi-jelszo'], self::FROM_WEBSITE)->assertOk();
        $this->asBrowserWithSession($this->lastSessionId())->putJson('/api/auth/password', [
            'current_password' => 'regi-jelszo',
            'password' => 'biztonsagos-uj',
            'password_confirmation' => 'biztonsagos-uj',
        ], self::FROM_WEBSITE)->assertNoContent();
        $this->assertTrue(Hash::check('biztonsagos-uj', $this->account->fresh()->password_hash));
    }

    private function attackerSetsAPassword(string $session): void
    {
        $this->app['auth']->forgetGuards();
        $this->asBrowserWithSession($session)->postJson('/api/auth/password/reset', [
            'password' => 'tamado-jelszo',
            'password_confirmation' => 'tamado-jelszo',
        ], self::FROM_WEBSITE);
    }

    private function assertThePlayersPasswordStands(): void
    {
        $this->assertFalse(Hash::check('tamado-jelszo', $this->account->fresh()->password_hash), 'The attacker took the account over after the player changed the password.');
    }

    public function test_a_password_change_ends_a_verified_code(): void
    {
        $this->attackerVerifiesTheCode()->assertOk();
        $session = $this->lastSessionId();

        $this->playerChangesThePassword();
        $this->attackerSetsAPassword($session);

        $this->assertThePlayersPasswordStands();
    }

    public function test_a_password_change_ends_a_code_not_typed_in_yet(): void
    {
        $this->playerChangesThePassword();

        $this->attackerVerifiesTheCode();
        $this->attackerSetsAPassword($this->lastSessionId());

        $this->assertThePlayersPasswordStands();
    }

    /** The same path without a password change in between: the owner's own reset works. */
    public function test_without_a_password_change_the_code_sets_a_new_password(): void
    {
        $this->attackerVerifiesTheCode()->assertOk();
        $this->attackerSetsAPassword($this->lastSessionId());

        $this->assertTrue(Hash::check('tamado-jelszo', $this->account->fresh()->password_hash));
    }
}
