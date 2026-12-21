<?php

namespace Tests\Feature\Http\Controllers\Auth;

use App\Actions\RecordAccountCountry;
use App\Models\Account;
use App\Models\AccountCountry;
use App\Models\PendingRegistration;
use App\Notifications\RegistrationCodeNotification;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\DataProvider;
use RuntimeException;
use Tests\TestCase;

class VerifyRegistrationControllerTest extends TestCase
{
    use LazilyRefreshDatabase;

    private const INVALID_CODE = 'A kód érvénytelen vagy lejárt.';

    private const TAKEN_MEANWHILE = 'Ez a név vagy e-mail-cím időközben foglalt lett. Ha most regisztráltál, próbálj belépni, különben regisztrálj újra.';

    /**
     * @param  array<string, string>  $headers
     */
    private function verify(mixed $code, string $email = 'patrik@example.com', array $headers = []): TestResponse
    {
        return $this->postJson('/api/auth/register/verify', ['email' => $email, 'code' => $code], $headers);
    }

    private function pending(string $code = '123456'): PendingRegistration
    {
        return PendingRegistration::factory()->withCode($code)->withPassword('titkos-jelszo')->create([
            'display_name' => 'PatrikT',
            'email' => 'patrik@example.com',
        ]);
    }

    public function test_returns_201_and_creates_the_account_from_a_valid_code(): void
    {
        $pending = $this->pending();

        $response = $this->verify('123456');

        $response->assertCreated()->assertExactJson(['data' => [
            'uuid' => '70404374-69da-35c1-82bc-fcf925aa903a',
            'username' => 'patrikt',
            'display_name' => 'PatrikT',
            'email' => 'patrik@example.com',
            'two_factor_enabled' => false,
            'can_manage' => false,
            'registered_at' => Account::query()->sole()->created_at->toIso8601String(),
        ]]);
        $this->assertDatabaseHas('accounts', [
            'uuid' => '70404374-69da-35c1-82bc-fcf925aa903a',
            'username' => 'patrikt',
            'display_name' => 'PatrikT',
            'email' => 'patrik@example.com',
            'registered_ip' => null, // RuneAuth fills it on the first join
            'password_hash' => $pending->password_hash,
        ], 'global');
        $this->assertModelMissing($pending);
    }

    public function test_verifying_from_the_website_logs_the_player_in(): void
    {
        $this->pending();

        $this->verify('123456', headers: self::FROM_WEBSITE)->assertCreated();

        $this->assertAuthenticatedAs(Account::query()->sole(), 'web');
    }

    public function test_a_website_verify_records_the_country(): void
    {
        $this->pending();

        $this->withHeader('CF-IPCountry', 'HU')->verify('123456', headers: self::FROM_WEBSITE)->assertCreated();

        $this->assertSame('HU', AccountCountry::query()->find(Account::query()->sole()->id)?->country);
    }

    public function test_a_verify_without_a_session_records_nothing(): void
    {
        $this->pending();

        $this->withHeader('CF-IPCountry', 'HU')->verify('123456')->assertCreated();

        $this->assertDatabaseCount('account_countries', 0);
    }

    public function test_a_failing_country_record_still_logs_in(): void
    {
        Exceptions::fake();
        $this->pending();
        $this->mock(RecordAccountCountry::class)->shouldReceive('handle')->andThrow(new RuntimeException('country store down'));

        $this->withHeader('CF-IPCountry', 'HU')->verify('123456', headers: self::FROM_WEBSITE)->assertCreated();

        $this->assertAuthenticatedAs(Account::query()->sole(), 'web');
        Exceptions::assertReported(RuntimeException::class);
    }

    public function test_verifying_from_outside_the_website_creates_the_account_without_login(): void
    {
        $this->pending();

        $this->verify('123456')->assertCreated();

        $this->assertDatabaseCount('accounts', 1, 'global');
        $this->assertGuest('web');
    }

    public function test_code_with_leading_zero_is_accepted(): void
    {
        $this->pending('012345');

        $this->verify('012345')->assertCreated();
    }

    public function test_email_is_matched_after_normalization(): void
    {
        $this->pending();

        $this->verify('123456', ' Patrik@Example.COM ')->assertCreated();
    }

    #[DataProvider('malformedCodes')]
    public function test_returns_422_for_a_malformed_code_without_counting_an_attempt(mixed $code, string $message): void
    {
        $pending = $this->pending('012345');

        $this->verify($code)->assertUnprocessable()->assertJsonValidationErrors(['code' => $message]);

        $this->assertDatabaseHas('pending_registrations', ['id' => $pending->id, 'attempts' => 0]);
    }

    /**
     * @return array<string, array{mixed, string}>
     */
    public static function malformedCodes(): array
    {
        $format = 'Kód formátuma érvénytelen.';

        return [
            'missing' => [null, 'Kód megadása kötelező.'],
            'json number (leading zero lost)' => [12345, 'Kód csak szöveg lehet.'],
            'too short' => ['12345', $format],
            'too long' => ['1234567', $format],
            'letter' => ['12a456', $format],
        ];
    }

    /**
     * MySQL matches "pátrik@…" to the pending "patrik@…" (accent-insensitive
     * collation), so an accented variant must not even reach the lookup: it
     * would give an outsider a fresh guess counter for the same registration.
     */
    public function test_returns_422_for_an_accented_variant_of_the_address_without_counting_a_guess(): void
    {
        $pending = $this->pending();

        $this->verify('654321', 'pátrik@example.com')
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['email' => 'E-mail-cím formátuma érvénytelen.']);

        $this->assertDatabaseHas('pending_registrations', ['id' => $pending->id, 'attempts' => 0]);
        $this->assertSame(0, RateLimiter::attempts('registration-verify-outsider:4dd5b8e61af89a9188746cdc6130a34365ed6008'));
    }

    public function test_returns_422_and_counts_an_attempt_for_a_wrong_code(): void
    {
        [$code, $session] = $this->pendingFromBrowser();

        $this->asBrowserWithSession($session)->verify(self::wrongCode($code), headers: self::FROM_WEBSITE)
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['code' => self::INVALID_CODE]);

        $this->assertDatabaseHas('pending_registrations', ['email' => 'patrik@example.com', 'attempts' => 1]);
        $this->assertDatabaseCount('accounts', 0, 'global');
    }

    public function test_pending_registration_is_dropped_after_the_configured_max_attempts(): void
    {
        config(['auth.registration_code.max_attempts' => 3]);
        [$code, $session] = $this->pendingFromBrowser();
        foreach (range(1, 3) as $guess) {
            $this->asBrowserWithSession($session)->verify(self::wrongCode($code), headers: self::FROM_WEBSITE)->assertUnprocessable();
        }

        $this->assertDatabaseCount('pending_registrations', 0);
        $this->asBrowserWithSession($session)->verify($code, headers: self::FROM_WEBSITE)
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['code' => self::INVALID_CODE]);
        $this->assertDatabaseCount('accounts', 0, 'global');
    }

    public function test_returns_422_for_a_correct_code_once_attempts_reached_the_limit(): void
    {
        [$code, $session] = $this->pendingFromBrowser();
        PendingRegistration::query()->where('email', 'patrik@example.com')->update(['attempts' => 5]);

        $this->asBrowserWithSession($session)->verify($code, headers: self::FROM_WEBSITE)
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['code' => self::INVALID_CODE]);

        $this->assertDatabaseCount('accounts', 0, 'global');
        $this->assertDatabaseCount('pending_registrations', 0);
    }

    /**
     * Requests without a session own no row (CodeRabbit, 2026-11-16): two
     * registrations started outside the website may share an address, and
     * each one's code must still work; a wrong code counts on the address's
     * outsider budget, not on either row.
     */
    public function test_rows_started_outside_the_website_are_matched_by_their_code(): void
    {
        $this->pending('123456');
        PendingRegistration::factory()->withCode('654321')->withPassword('masik-jelszo')->create([
            'username' => 'masik',
            'display_name' => 'Masik',
            'email' => 'patrik@example.com',
        ]);

        $this->verify('111111')->assertUnprocessable();
        $this->assertDatabaseMissing('pending_registrations', ['attempts' => 1]);

        $this->verify('654321')->assertCreated();
        $this->assertSame('Masik', Account::query()->sole()->display_name);
    }

    public function test_returns_422_for_an_expired_code(): void
    {
        PendingRegistration::factory()->expired()->withCode('123456')->create(['email' => 'patrik@example.com']);

        $this->verify('123456')->assertUnprocessable()->assertJsonValidationErrors(['code' => self::INVALID_CODE]);

        $this->assertDatabaseCount('accounts', 0, 'global');
    }

    public function test_returns_the_same_422_for_an_unknown_email(): void
    {
        $this->verify('123456', 'senki@example.com')
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['code' => self::INVALID_CODE]);
    }

    /**
     * @param  array<string, string>  $existingAccount
     */
    #[DataProvider('takenMeanwhile')]
    public function test_returns_422_and_cancels_when_the_name_or_email_got_an_account_meanwhile(array $existingAccount): void
    {
        Account::factory()->create($existingAccount);
        $pending = $this->pending();

        $this->verify('123456')->assertUnprocessable()->assertJsonValidationErrors(['email' => self::TAKEN_MEANWHILE]);

        $this->assertDatabaseCount('accounts', 1, 'global');
        $this->assertModelMissing($pending);
    }

    /**
     * @return array<string, array{array<string, string>}>
     */
    public static function takenMeanwhile(): array
    {
        return [
            'name' => [['display_name' => 'PatrikT']],
            'email' => [['email' => 'patrik@example.com']],
        ];
    }

    /**
     * The password is hashed when the code is mailed, the account saved when
     * it is redeemed. An operator lowering a PASSWORD_ARGON2_* setting in
     * between (phpunit.xml pins 1024 KiB; this hash used 2048) must not make
     * the registration fail: Eloquent's hashed cast would refuse the hash.
     */
    public function test_a_registration_started_before_argon2_settings_were_lowered_can_still_be_finished(): void
    {
        PendingRegistration::factory()->withCode('123456')->create([
            'display_name' => 'PatrikT',
            'email' => 'patrik@example.com',
            'password_hash' => Hash::driver('argon2id')->make('titkos-jelszo', ['memory' => 2048, 'time' => 1, 'threads' => 1]),
        ]);

        $this->verify('123456')->assertCreated();

        $this->assertDatabaseHas('accounts', ['username' => 'patrikt'], 'global');
    }

    public function test_returns_422_on_email_when_the_name_is_taken_at_the_moment_of_redeeming(): void
    {
        $pending = $this->pending();
        Account::creating(function (Account $account): void {
            if ($account->username === 'patrikt') {
                DB::connection('global')->table('accounts')->insert([
                    'uuid' => Account::offlineUuid('PATRIKT'),
                    'username' => 'patrikt',
                    'display_name' => 'PATRIKT',
                    'password_hash' => 'x',
                ]);
            }
        });

        $this->verify('123456')->assertUnprocessable()->assertJsonValidationErrors(['email' => self::TAKEN_MEANWHILE]);

        $this->assertModelMissing($pending);
    }

    public function test_returns_422_when_a_redeemed_code_is_used_again(): void
    {
        $this->pending();
        $this->verify('123456')->assertCreated();

        $this->verify('123456')->assertUnprocessable()->assertJsonValidationErrors(['code' => self::INVALID_CODE]);

        $this->assertDatabaseCount('accounts', 1, 'global');
    }

    public function test_re_registering_replaces_the_pending_code_with_the_newly_mailed_one(): void
    {
        Notification::fake();
        $registration = [
            'display_name' => 'PatrikT',
            'email' => 'patrik@example.com',
            'password' => 'titkos-jelszo',
            'password_confirmation' => 'titkos-jelszo',
            'terms' => true,
            'age_confirmed' => true,
        ];
        $fromWebsite = ['Origin' => 'http://localhost:5173'];
        $this->postJson('/api/auth/register', $registration, $fromWebsite)->assertAccepted();
        $old = PendingRegistration::query()->sole();
        $browserSession = $this->lastSessionId();
        $this->travel(61)->seconds();

        $this->asBrowserWithSession($browserSession)->postJson('/api/auth/register', $registration, $fromWebsite)->assertAccepted();

        $this->assertModelMissing($old);
        $codes = [];
        Notification::assertSentOnDemand(RegistrationCodeNotification::class, function (RegistrationCodeNotification $notification) use (&$codes): bool {
            $codes[] = $notification->code;

            return true;
        });
        [$oldCode, $newCode] = $codes;
        $this->verify($oldCode)->assertUnprocessable()->assertJsonValidationErrors(['code' => self::INVALID_CODE]);
        $this->verify($newCode)->assertCreated();
        $this->assertTrue(Hash::check('titkos-jelszo', Account::query()->sole()->password_hash));
    }

    /**
     * A registration started on the website: the mailed code and the id of
     * the browser session that owns it.
     *
     * @return array{string, string}
     */
    private function pendingFromBrowser(): array
    {
        Notification::fake();
        $this->postJson('/api/auth/register', [
            'display_name' => 'PatrikT',
            'email' => 'patrik@example.com',
            'password' => 'titkos-jelszo',
            'password_confirmation' => 'titkos-jelszo',
            'terms' => true,
            'age_confirmed' => true,
        ], self::FROM_WEBSITE)->assertAccepted();
        $session = $this->lastSessionId();

        $code = null;
        Notification::assertSentOnDemand(RegistrationCodeNotification::class, function (RegistrationCodeNotification $notification) use (&$code): bool {
            $code = $notification->code;

            return true;
        });

        return [$code, $session];
    }

    private static function wrongCode(string $code): string
    {
        return $code === '000000' ? '111111' : '000000';
    }

    /**
     * Another browser: its own session, none of the owner's cookies.
     */
    private function asOtherBrowser(): static
    {
        $this->app['auth']->forgetGuards();
        $this->app['session']->driver()->flush();
        $this->defaultCookies = [];

        return $this;
    }

    /**
     * @return array<string, array{bool}>
     */
    public static function outsiders(): array
    {
        return [
            'outside the website' => [false],
            'another browser' => [true],
        ];
    }

    #[DataProvider('outsiders')]
    public function test_wrong_codes_from_someone_else_do_not_cancel_the_registration(bool $fromWebsite): void
    {
        config(['auth.registration_code.max_attempts' => 3]);
        [$code, $session] = $this->pendingFromBrowser();

        foreach (range(1, 3) as $guess) {
            $this->asOtherBrowser()->verify(self::wrongCode($code), headers: $fromWebsite ? self::FROM_WEBSITE : [])
                ->assertUnprocessable()
                ->assertJsonValidationErrors(['code' => self::INVALID_CODE]);
        }

        $this->assertDatabaseHas('pending_registrations', ['email' => 'patrik@example.com', 'attempts' => 0]);
        $this->asBrowserWithSession($session)->verify($code, headers: self::FROM_WEBSITE)->assertCreated();
    }

    #[DataProvider('outsiders')]
    public function test_someone_else_is_refused_once_they_used_up_the_attempts(bool $fromWebsite): void
    {
        config(['auth.registration_code.max_attempts' => 3]);
        [$code] = $this->pendingFromBrowser();
        $headers = $fromWebsite ? self::FROM_WEBSITE : [];
        foreach (range(1, 3) as $guess) {
            $this->asOtherBrowser()->verify(self::wrongCode($code), headers: $headers)->assertUnprocessable();
        }

        $this->asOtherBrowser()->verify($code, headers: $headers)
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['code' => self::INVALID_CODE]);

        $this->assertDatabaseCount('accounts', 0, 'global');
    }

    public function test_the_right_code_from_another_browser_creates_the_account(): void
    {
        [$code] = $this->pendingFromBrowser();

        $this->asOtherBrowser()->verify($code, headers: self::FROM_WEBSITE)->assertCreated();

        $this->assertDatabaseCount('accounts', 1, 'global');
    }

    /**
     * A stranger's pending registration of the same address (owner, 2026-11-16:
     * the address is not reserved before it is verified), with its own code
     * that only reached the address's mailbox.
     */
    private function strangersPending(string $code): PendingRegistration
    {
        return PendingRegistration::factory()->withCode($code)->withPassword('tamado-jelszo')->create([
            'username' => 'tamado',
            'display_name' => 'Tamado',
            'email' => 'patrik@example.com',
            'owner_hash' => PendingRegistration::ownerHashFor('a stranger\'s session'),
        ]);
    }

    public function test_the_owner_verifying_first_wins_and_the_strangers_registration_goes(): void
    {
        [$code, $session] = $this->pendingFromBrowser();
        $this->strangersPending(self::wrongCode($code));

        $this->asBrowserWithSession($session)->verify($code, headers: self::FROM_WEBSITE)->assertCreated();

        $account = Account::query()->sole();
        $this->assertSame('PatrikT', $account->display_name);
        $this->assertTrue(Hash::check('titkos-jelszo', $account->password_hash));
        $this->assertDatabaseCount('pending_registrations', 0);
    }

    /**
     * The owner typing the stranger's code (it reached the owner's mailbox)
     * from the owner's own browser must not create the stranger's account,
     * with the stranger's password: a session checks only its own row.
     */
    public function test_the_strangers_code_typed_in_the_owners_browser_creates_nothing(): void
    {
        [$code, $session] = $this->pendingFromBrowser();
        $stranger = $this->strangersPending(self::wrongCode($code));

        $this->asBrowserWithSession($session)->verify(self::wrongCode($code), headers: self::FROM_WEBSITE)
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['code' => self::INVALID_CODE]);

        $this->assertDatabaseCount('accounts', 0, 'global');
        $this->assertDatabaseHas('pending_registrations', ['display_name' => 'PatrikT', 'attempts' => 1]);
        $this->assertDatabaseHas('pending_registrations', ['id' => $stranger->id, 'attempts' => 0]);
    }

    /**
     * The owner's own row expired (not yet swept) and the newest mail in the
     * owner's box is the stranger's: typed in the owner's browser, it must
     * not create the stranger's account either.
     */
    public function test_the_strangers_code_typed_after_the_owners_row_expired_creates_nothing(): void
    {
        [$code, $session] = $this->pendingFromBrowser();
        $this->travel(16)->minutes();
        $this->strangersPending(self::wrongCode($code));

        $this->asBrowserWithSession($session)->verify(self::wrongCode($code), headers: self::FROM_WEBSITE)
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['code' => self::INVALID_CODE]);

        $this->assertDatabaseCount('accounts', 0, 'global');
    }

    public function test_another_device_with_one_rows_right_code_creates_that_rows_account(): void
    {
        [$code] = $this->pendingFromBrowser();
        $this->strangersPending(self::wrongCode($code));

        $this->asOtherBrowser()->verify(self::wrongCode($code), headers: self::FROM_WEBSITE)->assertCreated();

        $this->assertSame('Tamado', Account::query()->sole()->display_name);
        $this->assertDatabaseCount('pending_registrations', 0);
    }

    public function test_wrong_codes_from_the_registering_browser_still_cancel_it(): void
    {
        config(['auth.registration_code.max_attempts' => 3]);
        [$code, $session] = $this->pendingFromBrowser();

        foreach (range(1, 3) as $guess) {
            $this->asBrowserWithSession($session)->verify(self::wrongCode($code), headers: self::FROM_WEBSITE)->assertUnprocessable();
        }

        $this->assertDatabaseCount('pending_registrations', 0);
    }

    public function test_returns_429_after_the_per_minute_limit_from_config(): void
    {
        config(['rate_limits.register_verify.per_minute' => 2]);
        $this->verify('123456', 'senki@example.com')->assertUnprocessable();
        $this->verify('123456', 'senki@example.com')->assertUnprocessable();

        $this->verify('123456', 'senki@example.com')
            ->assertTooManyRequests()
            ->assertJsonPath('message', fn (string $message): bool => str_starts_with($message, 'Túl sok próbálkozás.'));
    }
}
