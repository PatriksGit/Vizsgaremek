<?php

namespace Tests\Feature\Http\Controllers\Auth;

use App\Actions\RecordAccountCountry;
use App\Exceptions\Auth\AccountLocked;
use App\Exceptions\Auth\InvalidCredentials;
use App\Models\Account;
use App\Models\AccountCountry;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\DataProvider;
use RuntimeException;
use Tests\TestCase;

class LoginControllerTest extends TestCase
{
    use LazilyRefreshDatabase;

    /**
     * Made by PAxAuth's own hasher (argon2-jvm 2.12, iterations 3, 128 MiB, 4 lanes)
     * for the password "titkos-jelszo".
     */
    private const PLUGIN_HASH = '$argon2id$v=19$m=131072,t=3,p=4$8tYmWSvlEWcQTgkQa4byaQ$zXZHMX4uDnPxBJ8QXQN7kl3JoMEa+mHScMr7XvHi1E8';

    private function account(string $displayName = 'PatrikT'): Account
    {
        return Account::factory()->withPassword('titkos-jelszo')->create(['display_name' => $displayName]);
    }

    /**
     * Insert an account with a hash the plugin made, past the model's hashed
     * cast (which only accepts hashes within the test's argon2 settings).
     */
    private function pluginAccount(): void
    {
        DB::connection('global')->table('accounts')->insert([
            'uuid' => Account::offlineUuid('PatrikT'),
            'username' => 'patrikt',
            'display_name' => 'PatrikT',
            'password_hash' => self::PLUGIN_HASH,
        ]);
    }

    private function login(mixed $username = 'PatrikT', mixed $password = 'titkos-jelszo', bool $fromWebsite = true): TestResponse
    {
        return $this->postJson('/api/auth/login', ['username' => $username, 'password' => $password], $fromWebsite ? self::FROM_WEBSITE : []);
    }

    /**
     * New passwords may not contain a space any more (the in-game /login
     * splits at it), but a password set before that still logs in here.
     */
    public function test_an_older_password_with_a_space_still_logs_in(): void
    {
        Account::factory()->withPassword('titkos jelszo')->create(['display_name' => 'PatrikT']);

        $this->login('PatrikT', 'titkos jelszo')->assertOk();
    }

    public function test_returns_200_with_the_account_and_logs_in(): void
    {
        $account = $this->account();

        $response = $this->login();

        $response->assertOk()->assertExactJson(['data' => [
            'uuid' => '70404374-69da-35c1-82bc-fcf925aa903a',
            'username' => 'patrikt',
            'display_name' => 'PatrikT',
            'email' => $account->email,
            'two_factor_enabled' => false,
            'can_manage' => false,
            'registered_at' => $account->refresh()->created_at->toIso8601String(),
        ]]);
        $this->assertAuthenticatedAs($account, 'web');
    }

    public function test_session_id_is_regenerated_on_login(): void
    {
        $this->account();
        $session = $this->app['session']->driver();
        $session->start();
        $oldId = $session->getId();
        $session->save();

        $this->asBrowserWithSession($oldId)->login()->assertOk();

        $this->assertNotSame($oldId, $this->lastSessionId());
    }

    public function test_username_is_case_insensitive_and_trimmed(): void
    {
        $account = $this->account();

        $this->login(' patrikt ')->assertOk();

        $this->assertAuthenticatedAs($account, 'web');
    }

    public function test_logging_in_again_switches_to_the_new_account(): void
    {
        $this->account();
        $other = $this->account('Masvalaki');
        $this->login()->assertOk();

        $this->login('Masvalaki')->assertOk();

        $this->assertAuthenticatedAs($other, 'web');
    }

    /**
     * @param  array{string, string}  $credentials
     */
    #[DataProvider('wrongCredentials')]
    public function test_returns_the_same_422_for_a_wrong_password_and_an_unknown_user(array $credentials): void
    {
        $this->account();

        $this->login(...$credentials)
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['username' => InvalidCredentials::MESSAGE])
            ->assertJsonPath('code', 'auth.invalid_credentials');

        $this->assertGuest('web');
    }

    /**
     * @return array<string, array{array{string, string}}>
     */
    public static function wrongCredentials(): array
    {
        return [
            'wrong password' => [['PatrikT', 'rossz-jelszo']],
            'unknown user' => [['Senki', 'titkos-jelszo']],
        ];
    }

    #[DataProvider('malformedUsernames')]
    public function test_returns_422_for_a_malformed_username_without_querying_the_username_column(mixed $username, string $message, string $code): void
    {
        $this->logAuthQueries();

        $this->login($username)->assertUnprocessable()->assertJsonValidationErrors(['username' => $message])->assertJsonPath('code', $code);

        $this->assertNoQueryMentions('global', 'username', 'Non-ASCII input would make MySQL fail on the ascii username column.');
        $this->assertGuest('web');
    }

    /**
     * A name breaking the pattern gets the same answer as wrong credentials,
     * message and code alike: the code never tells more than the message.
     *
     * @return array<string, array{mixed, string, string}>
     */
    public static function malformedUsernames(): array
    {
        return [
            'missing' => [null, 'Játékosnév megadása kötelező.', 'validation_failed'],
            'array' => [['PatrikT'], 'Játékosnév csak szöveg lehet.', 'validation_failed'],
            'accented' => ['őrült', InvalidCredentials::MESSAGE, 'auth.invalid_credentials'],
            'too short' => ['ab', InvalidCredentials::MESSAGE, 'auth.invalid_credentials'],
            'space inside' => ['Patrik T', InvalidCredentials::MESSAGE, 'auth.invalid_credentials'],
        ];
    }

    public function test_returns_422_for_an_overlong_password_before_hashing(): void
    {
        $this->account();

        $this->login('PatrikT', str_repeat('a', 129))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['password' => 'Jelszó legfeljebb 128 karakter lehet.']);

        $this->assertGuest('web');
    }

    public function test_plugin_made_hash_logs_in(): void
    {
        $this->pluginAccount();

        $this->login()->assertOk();

        $this->assertAuthenticated('web');
    }

    public function test_login_never_rewrites_the_plugin_hash(): void
    {
        $this->pluginAccount();

        $this->login()->assertOk();

        $this->assertDatabaseHas('accounts', ['username' => 'patrikt', 'password_hash' => self::PLUGIN_HASH], 'global');
    }

    /**
     * @param  array<string, bool>  $flags
     */
    #[DataProvider('accountsKeptOffTheWebsite')]
    public function test_returns_422_for_a_blocked_account_with_the_right_password(array $flags, string $message, string $code): void
    {
        $this->blockAccount($this->account(), $flags);

        $this->login()->assertUnprocessable()->assertJsonValidationErrors(['username' => $message])->assertJsonPath('code', $code);

        $this->assertGuest('web');
    }

    /**
     * @return array<string, array{array<string, bool>, string, string}>
     */
    public static function accountsKeptOffTheWebsite(): array
    {
        return [
            'locked' => [['locked' => true], AccountLocked::MESSAGE, 'auth.account_locked'],
            // A lock is told before any 2FA code is asked for.
            'locked and two-factor' => [['locked' => true, 'twofa_enabled' => true], AccountLocked::MESSAGE, 'auth.account_locked'],
        ];
    }

    public function test_a_locked_account_with_a_wrong_password_gets_the_usual_answer(): void
    {
        $this->blockAccount($this->account(), ['locked' => true]);

        $this->login('PatrikT', 'rossz-jelszo')
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['username' => InvalidCredentials::MESSAGE])
            ->assertJsonPath('code', 'auth.invalid_credentials');
    }

    public function test_a_login_records_the_country(): void
    {
        $account = $this->account();

        $this->withHeader('CF-IPCountry', 'HU')->login()->assertOk();

        $this->assertSame('HU', AccountCountry::query()->find($account->id)?->country);
    }

    #[DataProvider('refusedLogins')]
    public function test_a_refused_login_records_nothing(string $case): void
    {
        $account = $this->account();
        match ($case) {
            'wrong password' => null,
            'locked' => $this->blockAccount($account, ['locked' => true]),
            'two-factor step' => $this->enableTwoFactor($account),
        };

        $this->withHeader('CF-IPCountry', 'HU')->login('PatrikT', $case === 'wrong password' ? 'rossz-jelszo' : 'titkos-jelszo');

        $this->assertDatabaseCount('account_countries', 0);
    }

    /**
     * @return array<string, array{string}>
     */
    public static function refusedLogins(): array
    {
        return [
            'wrong password' => ['wrong password'],
            'locked account' => ['locked'],
            'two-factor password step (202)' => ['two-factor step'],
        ];
    }

    public function test_a_failing_country_record_still_logs_in(): void
    {
        Exceptions::fake();
        $account = $this->account();
        $this->mock(RecordAccountCountry::class)->shouldReceive('handle')->andThrow(new RuntimeException('country store down'));

        $this->withHeader('CF-IPCountry', 'HU')->login()->assertOk();

        $this->assertAuthenticatedAs($account, 'web');
        Exceptions::assertReported(RuntimeException::class);
    }

    public function test_a_later_login_keeps_the_first_country(): void
    {
        $account = $this->account();
        $this->withHeader('CF-IPCountry', 'HU')->login()->assertOk();
        $this->postJson('/api/auth/logout', [], self::FROM_WEBSITE);

        $this->withHeader('CF-IPCountry', 'DE')->login()->assertOk();

        $this->assertSame('HU', AccountCountry::query()->find($account->id)?->country);
    }

    public function test_returns_403_from_outside_the_website(): void
    {
        $this->account();

        $this->login(fromWebsite: false)
            ->assertForbidden()
            ->assertJson(['message' => 'A bejelentkezés csak a weboldalról lehetséges.', 'code' => 'auth.website_only']);

        $this->assertGuest('web');
    }

    public function test_returns_429_after_the_per_username_and_ip_limit_from_config(): void
    {
        config(['rate_limits.login.per_minute' => 2]);
        $this->account();
        $this->login('PatrikT', 'rossz-jelszo')->assertUnprocessable();
        $this->login('PatrikT', 'rossz-jelszo')->assertUnprocessable();

        $this->login('PatrikT', 'rossz-jelszo')->assertTooManyRequests();

        $this->login('Masvalaki', 'rossz-jelszo')->assertUnprocessable();
    }

    public function test_returns_429_after_the_per_ip_limit_from_config(): void
    {
        config(['rate_limits.login.per_minute_per_ip' => 3]);
        $this->login('Elso', 'rossz-jelszo')->assertUnprocessable();
        $this->login('Masodik', 'rossz-jelszo')->assertUnprocessable();
        $this->login('Harmadik', 'rossz-jelszo')->assertUnprocessable();

        $this->login('Negyedik', 'rossz-jelszo')
            ->assertTooManyRequests()
            ->assertJsonPath('message', fn (string $message): bool => str_starts_with($message, 'Túl sok próbálkozás.'));
    }

    public function test_returns_429_with_the_wait_in_minutes_in_hungarian(): void
    {
        $this->freezeTime();
        config(['rate_limits.login.per_minute' => 1]);
        $this->login('PatrikT', 'rossz-jelszo')->assertUnprocessable();

        $response = $this->login('PatrikT', 'rossz-jelszo');

        $response->assertTooManyRequests()
            ->assertExactJson(['message' => 'Túl sok próbálkozás. Próbáld újra 1 perc múlva.', 'code' => 'too_many_requests'])
            ->assertHeader('Retry-After', '60');
    }

    public function test_returns_429_with_the_wait_in_seconds_under_a_minute(): void
    {
        $this->freezeTime();
        config(['rate_limits.login.per_minute' => 1]);
        $this->login('PatrikT', 'rossz-jelszo')->assertUnprocessable();
        $this->travel(35)->seconds();

        $response = $this->login('PatrikT', 'rossz-jelszo');

        $response->assertTooManyRequests()
            ->assertExactJson(['message' => 'Túl sok próbálkozás. Próbáld újra 25 másodperc múlva.', 'code' => 'too_many_requests']);
    }

    /**
     * Wrong passwords to one name from many IPs (owner, 2026-11-30, OWASP: the
     * counter of failed logins belongs to the account, not the IP).
     */
    private function wrongFrom(int $clients, string $username = 'PatrikT'): void
    {
        foreach (range(1, $clients) as $client) {
            $this->withServerVariables(['REMOTE_ADDR' => '198.51.100.'.$client])->login($username, 'rossz-jelszo')->assertUnprocessable();
        }
    }

    public function test_failed_logins_from_many_ips_use_up_the_names_budget_even_for_the_right_password(): void
    {
        $this->freezeTime();
        config(['rate_limits.login_failures.per_hour' => 3]);
        $this->account();
        $this->wrongFrom(3);

        $this->withServerVariables(['REMOTE_ADDR' => '203.0.113.9'])->login('patrikt')
            ->assertTooManyRequests()
            ->assertJsonPath('code', 'auth.login_failures_spent')
            ->assertHeader('Retry-After', '3600');
        $this->assertGuest('web');

        $this->travel(61)->minutes();
        $this->withServerVariables(['REMOTE_ADDR' => '203.0.113.9'])->login()->assertOk();
    }

    public function test_only_a_wrong_password_is_a_failed_login(): void
    {
        config(['rate_limits.login_failures.per_hour' => 2]);
        $account = $this->account();
        $this->wrongFrom(1);
        // A locked account's right password is a refusal, not a failure.
        $this->blockAccount($account, ['locked' => true]);
        $this->login()->assertUnprocessable()->assertJsonPath('code', 'auth.account_locked');
        $this->login()->assertUnprocessable()->assertJsonPath('code', 'auth.account_locked');

        $this->login()->assertUnprocessable()->assertJsonPath('code', 'auth.account_locked');
    }

    public function test_a_right_password_refills_the_budget(): void
    {
        config(['rate_limits.login_failures.per_hour' => 2]);
        $this->account();
        $this->wrongFrom(1);
        $this->login()->assertOk();
        $this->postJson('/api/auth/logout', [], self::FROM_WEBSITE);
        $this->app['auth']->forgetGuards();

        $this->wrongFrom(1);
        $this->login()->assertOk();
    }

    public function test_another_names_budget_is_not_touched(): void
    {
        config(['rate_limits.login_failures.per_hour' => 2]);
        $this->account();
        $this->account('Masvalaki');
        $this->wrongFrom(2);

        $this->login('Masvalaki')->assertOk();
    }
}
