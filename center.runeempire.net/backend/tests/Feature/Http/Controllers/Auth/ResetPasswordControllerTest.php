<?php

namespace Tests\Feature\Http\Controllers\Auth;

use App\Actions\ChangeAccountEmail;
use App\Actions\CheckTwoFactorCode;
use App\Exceptions\Auth\AccountLocked;
use App\Exceptions\Auth\InvalidCredentials;
use App\Models\Account;
use App\Models\PasswordResetCode;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

class ResetPasswordControllerTest extends TestCase
{
    use LazilyRefreshDatabase;

    private const START_AGAIN = 'A jelszó-visszaállítás lejárt, kérj új kódot.';

    private function account(string $displayName = 'PatrikT', string $email = 'patrik@example.com'): Account
    {
        return Account::factory()->withPassword('regi-jelszo')->create(['display_name' => $displayName, 'email' => $email]);
    }

    /**
     * Verify a mailed code for the account from a browser (a fresh one, or
     * the given session's), and return the session id that holds the permission.
     */
    private function verifiedBrowser(Account $account, ?string $session = null): string
    {
        PasswordResetCode::factory()->forAccount($account)->withCode('123456')->create();

        if ($session === null) {
            $this->app['auth']->forgetGuards();
            $this->app['session']->driver()->flush();
            $this->defaultCookies = [];
        } else {
            $this->asBrowserWithSession($session);
        }

        $this->postJson('/api/auth/password/forgot/verify', ['email' => $account->email, 'code' => '123456'], self::FROM_WEBSITE)->assertOk();

        return $this->lastSessionId();
    }

    private function loginAndGetSessionId(string $username = 'PatrikT', string $password = 'regi-jelszo'): string
    {
        $this->app['auth']->forgetGuards();
        $this->app['session']->driver()->flush();
        $this->defaultCookies = [];
        $this->postJson('/api/auth/login', ['username' => $username, 'password' => $password], self::FROM_WEBSITE)->assertOk();

        return $this->lastSessionId();
    }

    /**
     * @param  array<string, mixed>  $overrides
     * @param  array<string, string>  $headers
     */
    private function reset(array $overrides = [], array $headers = self::FROM_WEBSITE): TestResponse
    {
        return $this->postJson('/api/auth/password/reset', [
            'password' => 'uj-titkos-jelszo',
            'password_confirmation' => 'uj-titkos-jelszo',
            ...$overrides,
        ], $headers);
    }

    private function assertPasswordUnchanged(Account $account): void
    {
        $this->assertTrue(Hash::check('regi-jelszo', $account->fresh()->password_hash), 'A refused reset must keep the old password.');
    }

    public function test_sets_the_new_password_and_returns_the_name(): void
    {
        $account = $this->account();
        $session = $this->verifiedBrowser($account);

        $this->asBrowserWithSession($session)->reset()->assertOk()->assertExactJson(['data' => ['username' => 'PatrikT']]);

        $hash = $account->fresh()->password_hash;
        $this->assertStringStartsWith('$argon2id$', $hash);
        $this->assertTrue(Hash::check('uj-titkos-jelszo', $hash));
        $this->assertFalse(Hash::check('regi-jelszo', $hash));
    }

    public function test_the_new_password_logs_in_and_the_old_one_does_not(): void
    {
        $account = $this->account();
        $this->asBrowserWithSession($this->verifiedBrowser($account))->reset()->assertOk();

        $this->loginAndGetSessionId(password: 'uj-titkos-jelszo');

        $this->app['auth']->forgetGuards();
        $this->app['session']->driver()->flush();
        $this->defaultCookies = [];
        $this->postJson('/api/auth/login', ['username' => 'PatrikT', 'password' => 'regi-jelszo'], self::FROM_WEBSITE)
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['username' => InvalidCredentials::MESSAGE]);
    }

    /**
     * Someone who spent the name's failed logins keeps the player out of the
     * website login; the reset is the way back in (OWASP), at once.
     */
    public function test_a_reset_refills_the_names_failed_logins(): void
    {
        config(['rate_limits.login_failures.per_hour' => 2]);
        $account = $this->account();
        foreach (['198.51.100.1', '198.51.100.2'] as $ip) {
            $this->withServerVariables(['REMOTE_ADDR' => $ip])
                ->postJson('/api/auth/login', ['username' => 'PatrikT', 'password' => 'rossz-jelszo'], self::FROM_WEBSITE)
                ->assertUnprocessable();
        }
        $this->postJson('/api/auth/login', ['username' => 'PatrikT', 'password' => 'regi-jelszo'], self::FROM_WEBSITE)
            ->assertTooManyRequests()->assertJsonPath('code', 'auth.login_failures_spent');

        $this->asBrowserWithSession($this->verifiedBrowser($account))->reset()->assertOk();

        $this->loginAndGetSessionId(password: 'uj-titkos-jelszo');
    }

    /**
     * Staff often change an e-mail because the old address is someone else's
     * (2026-11-26): a reset verified through the old address must not finish.
     */
    public function test_reset_permission_from_before_an_email_change_fails(): void
    {
        $account = $this->account();
        $this->verifiedBrowser($account);

        $manager = Account::factory()->create(['display_name' => 'Boss']);
        app(ChangeAccountEmail::class)->handle($manager, 'boss@example.com', $account, 'new@example.com');

        $this->reset()->assertUnprocessable()->assertJsonPath('code', 'auth.reset_expired');
        $this->assertPasswordUnchanged($account);
    }

    public function test_without_a_verified_code_it_says_to_start_again(): void
    {
        $account = $this->account();

        $this->reset()->assertUnprocessable()->assertJsonValidationErrors(['reset' => self::START_AGAIN])->assertJsonPath('code', 'auth.reset_expired');

        $this->assertPasswordUnchanged($account);
    }

    public function test_the_permission_expires_after_ten_minutes(): void
    {
        $account = $this->account();
        $session = $this->verifiedBrowser($account);

        $this->travel(11)->minutes();

        $this->asBrowserWithSession($session)->reset()->assertUnprocessable()->assertJsonValidationErrors(['reset' => self::START_AGAIN])->assertJsonPath('code', 'auth.reset_expired');
        $this->assertPasswordUnchanged($account);
    }

    public function test_the_permission_works_once(): void
    {
        $account = $this->account();
        $this->asBrowserWithSession($this->verifiedBrowser($account))->reset()->assertOk();

        $this->asBrowserWithSession($this->lastSessionId())
            ->reset(['password' => 'harmadik-jelszo', 'password_confirmation' => 'harmadik-jelszo'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['reset' => self::START_AGAIN])->assertJsonPath('code', 'auth.reset_expired');

        $this->assertTrue(Hash::check('uj-titkos-jelszo', $account->fresh()->password_hash));
    }

    public function test_the_session_id_from_before_the_reset_cannot_use_the_permission_again(): void
    {
        $account = $this->account();
        $session = $this->verifiedBrowser($account);
        $this->asBrowserWithSession($session)->reset()->assertOk();

        $this->asBrowserWithSession($session)
            ->reset(['password' => 'harmadik-jelszo', 'password_confirmation' => 'harmadik-jelszo'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['reset' => self::START_AGAIN])->assertJsonPath('code', 'auth.reset_expired');

        $this->assertTrue(Hash::check('uj-titkos-jelszo', $account->fresh()->password_hash));
    }

    public function test_another_browser_cannot_use_the_permission(): void
    {
        $account = $this->account();
        $this->verifiedBrowser($account);

        $this->app['session']->driver()->flush();
        $this->defaultCookies = [];
        $this->reset()->assertUnprocessable()->assertJsonValidationErrors(['reset' => self::START_AGAIN])->assertJsonPath('code', 'auth.reset_expired');

        $this->assertPasswordUnchanged($account);
    }

    public function test_a_deleted_account_cannot_be_reset(): void
    {
        $account = $this->account();
        $session = $this->verifiedBrowser($account);
        DB::connection('global')->table('accounts')->where('id', $account->id)->delete();

        $this->asBrowserWithSession($session)->reset()->assertUnprocessable()->assertJsonValidationErrors(['reset' => self::START_AGAIN])->assertJsonPath('code', 'auth.reset_expired');
    }

    public function test_refuses_a_password_breaking_the_policy_and_keeps_the_permission(): void
    {
        $account = $this->account();
        $session = $this->verifiedBrowser($account);

        $this->asBrowserWithSession($session)
            ->reset(['password' => 'uj-titkos-jelszo😀', 'password_confirmation' => 'uj-titkos-jelszo😀'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['password' => 'Jelszó csak magyar vagy angol betűket, számokat és alap jeleket (pl. ! @ # _ -) tartalmazhat, szóközt nem.']);

        $this->asBrowserWithSession($session)
            ->reset(['password_confirmation' => 'mas-titkos-jelszo'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['password' => 'A két jelszó nem egyezik.']);

        $this->assertPasswordUnchanged($account);

        $this->asBrowserWithSession($session)->reset()->assertOk();
    }

    public function test_ends_the_logged_in_session_and_other_sessions(): void
    {
        $account = $this->account();
        $otherSession = $this->loginAndGetSessionId();
        $thisSession = $this->verifiedBrowser($account, $this->loginAndGetSessionId());

        $this->asBrowserWithSession($thisSession)->reset()->assertOk();
        // Logged out by the reset itself, not only on the next request.
        $this->assertGuest('web');
        $afterReset = $this->lastSessionId();

        $this->asBrowserWithSession($afterReset)->getJson('/api/auth/me', self::FROM_WEBSITE)->assertJsonMissingPath('data.uuid');
        $this->asBrowserWithSession($otherSession)->getJson('/api/auth/me', self::FROM_WEBSITE)->assertJsonMissingPath('data.uuid');
    }

    public function test_a_visitor_logged_in_as_another_account_stays_logged_in(): void
    {
        $this->account('Masvalaki', 'masik@example.com');
        $victim = $this->account();
        $session = $this->verifiedBrowser($victim, $this->loginAndGetSessionId('Masvalaki'));

        $this->asBrowserWithSession($session)->reset()->assertOk();

        $this->asBrowserWithSession($this->lastSessionId())->getJson('/api/auth/me', self::FROM_WEBSITE)->assertJsonPath('data.username', 'masvalaki');
    }

    public function test_a_locked_account_can_reset_but_still_cannot_log_in(): void
    {
        $account = $this->account();
        $this->blockAccount($account, ['locked' => true]);

        $this->asBrowserWithSession($this->verifiedBrowser($account))->reset()->assertOk();

        $this->app['auth']->forgetGuards();
        $this->app['session']->driver()->flush();
        $this->defaultCookies = [];
        $this->postJson('/api/auth/login', ['username' => 'PatrikT', 'password' => 'uj-titkos-jelszo'], self::FROM_WEBSITE)
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['username' => AccountLocked::MESSAGE]);
    }

    /** The e-mail alone must not get past 2FA (owner, 2026-11-22): the verify answer says the code is needed. */
    public function test_verify_says_a_two_factor_account_needs_its_code(): void
    {
        $account = $this->account();
        $this->enableTwoFactor($account);
        PasswordResetCode::factory()->forAccount($account)->withCode('123456')->create();

        $this->postJson('/api/auth/password/forgot/verify', ['email' => $account->email, 'code' => '123456'], self::FROM_WEBSITE)
            ->assertOk()
            ->assertExactJson(['data' => ['two_factor_required' => true]]);
    }

    public function test_a_two_factor_account_resets_with_its_code(): void
    {
        $account = $this->account();
        $this->enableTwoFactor($account);

        $this->asBrowserWithSession($this->verifiedBrowser($account))->reset(['two_factor_code' => $this->totp()])->assertOk();

        $this->assertTrue(Hash::check('uj-titkos-jelszo', $account->fresh()->password_hash));
    }

    public function test_a_two_factor_account_without_its_code_keeps_its_password_and_the_permission(): void
    {
        $account = $this->account();
        $this->enableTwoFactor($account);
        $session = $this->verifiedBrowser($account);

        $this->asBrowserWithSession($session)->reset()
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['two_factor_code' => 'Add meg a hitelesítő alkalmazásban látható kódot.']);
        $this->assertPasswordUnchanged($account);

        $this->asBrowserWithSession($session)->reset(['two_factor_code' => $this->totp()])->assertOk();
    }

    public function test_a_wrong_two_factor_code_is_refused_and_counted(): void
    {
        config(['rate_limits.two_factor_guesses.per_hour' => 1]);
        $account = $this->account();
        $this->enableTwoFactor($account);
        $session = $this->verifiedBrowser($account);

        $this->asBrowserWithSession($session)->reset(['two_factor_code' => $this->totp(5)])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['two_factor_code' => CheckTwoFactorCode::WRONG_CODE]);
        $this->assertPasswordUnchanged($account);

        $this->asBrowserWithSession($session)->reset(['two_factor_code' => $this->totp()])
            ->assertTooManyRequests()
            ->assertJsonPath('code', 'auth.two_factor_guesses_spent');
        $this->assertPasswordUnchanged($account);
    }

    public function test_an_account_without_two_factor_ignores_a_code(): void
    {
        $account = $this->account();

        $this->asBrowserWithSession($this->verifiedBrowser($account))->reset(['two_factor_code' => '000000'])->assertOk();
    }

    public function test_the_two_factor_code_must_be_six_digits(): void
    {
        $account = $this->account();
        $this->enableTwoFactor($account);

        $this->asBrowserWithSession($this->verifiedBrowser($account))->reset(['two_factor_code' => '12345'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('two_factor_code');
    }

    public function test_reset_is_rate_limited_per_ip(): void
    {
        for ($request = 1; $request <= 10; $request++) {
            $this->reset()->assertUnprocessable();
        }

        $this->reset()->assertTooManyRequests();
    }

    public function test_is_refused_outside_the_website(): void
    {
        $account = $this->account();

        $this->reset(headers: [])
            ->assertForbidden()
            ->assertJson(['message' => 'A jelszó-visszaállítás csak a weboldalról lehetséges.', 'code' => 'auth.website_only']);

        $this->assertPasswordUnchanged($account);
    }
}
