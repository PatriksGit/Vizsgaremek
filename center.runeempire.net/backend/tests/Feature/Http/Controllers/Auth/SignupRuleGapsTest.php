<?php

namespace Tests\Feature\Http\Controllers\Auth;

use App\Models\Account;
use App\Models\PasswordResetCode;
use App\Models\PendingRegistration;
use App\Notifications\PasswordResetCodeNotification;
use App\Support\RegistrationCode;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Support\Facades\Notification;
use RuntimeException;
use Tests\TestCase;

/**
 * Rules of the mailed codes and of create:user that no other test held.
 */
class SignupRuleGapsTest extends TestCase
{
    use LazilyRefreshDatabase;

    /** Another live registration of the address must not keep this browser's expired code alive. */
    public function test_the_own_expired_code_is_refused_while_another_registration_lives(): void
    {
        $this->withSession(['registration_owner' => 'sajat']);
        PendingRegistration::factory()->withCode('123456')->create(['username' => 'patrikt', 'display_name' => 'PatrikT', 'email' => 'patrik@example.com', 'owner_hash' => PendingRegistration::ownerHashFor('sajat'), 'expires_at' => now()->subMinute()]);
        PendingRegistration::factory()->withCode('654321')->create(['username' => 'masik', 'display_name' => 'Masik', 'email' => 'patrik@example.com', 'owner_hash' => PendingRegistration::ownerHashFor('masik')]);

        $this->postJson('/api/auth/register/verify', ['email' => 'patrik@example.com', 'code' => '123456'], self::FROM_WEBSITE)->assertUnprocessable();

        $this->assertDatabaseCount('accounts', 0, 'global');
    }

    /** The mail went out but its code could not be stored: the next try must mail one that works. */
    public function test_a_reset_code_that_could_not_be_stored_does_not_start_the_cooldown(): void
    {
        Notification::fake();
        Exceptions::fake();
        Account::factory()->create(['display_name' => 'PatrikT', 'email' => 'patrik@example.com']);
        $fails = true;
        PasswordResetCode::creating(function () use (&$fails): void {
            if ($fails) {
                throw new RuntimeException('the database went away');
            }
        });
        $this->postJson('/api/auth/password/forgot', ['email' => 'patrik@example.com'])->assertStatus(500);
        $fails = false;

        $this->postJson('/api/auth/password/forgot', ['email' => 'patrik@example.com'])->assertAccepted();

        Notification::assertSentOnDemandTimes(PasswordResetCodeNotification::class, 2);
    }

    /** A code mailed after this one was verified must not undo the finished reset. */
    public function test_a_finished_reset_ends_a_code_mailed_meanwhile(): void
    {
        $account = Account::factory()->create(['display_name' => 'PatrikT', 'email' => 'patrik@example.com']);
        PasswordResetCode::factory()->forAccount($account)->withCode('123456')->create();
        $this->postJson('/api/auth/password/forgot/verify', ['email' => 'patrik@example.com', 'code' => '123456'], self::FROM_WEBSITE)->assertOk();
        $session = $this->lastSessionId();
        PasswordResetCode::create(['account_id' => $account->id, 'code_hash' => RegistrationCode::hash('654321'), 'expires_at' => now()->addMinutes(15)]);

        $this->asBrowserWithSession($session)->postJson('/api/auth/password/reset', ['password' => 'uj-jelszo-1', 'password_confirmation' => 'uj-jelszo-1'], self::FROM_WEBSITE)->assertOk();

        $this->asBrowserWithSession('')->postJson('/api/auth/password/forgot/verify', ['email' => 'patrik@example.com', 'code' => '654321'], self::FROM_WEBSITE)->assertUnprocessable();
    }

    public function test_create_user_stores_the_address_trimmed_and_lowercased(): void
    {
        $this->artisan('create:user', ['username' => 'PatrikT', 'email' => ' Patrik@Example.com ', '--password' => 'titkos-jelszo'])->assertSuccessful();

        $this->assertSame('patrik@example.com', Account::query()->sole()->email);
    }

    /** Expired reset codes of other accounts go with the next code asked for. */
    public function test_asking_for_a_reset_code_sweeps_the_expired_ones(): void
    {
        Notification::fake();
        $other = Account::factory()->create(['display_name' => 'Masik', 'email' => 'masik@example.com']);
        PasswordResetCode::create(['account_id' => $other->id, 'code_hash' => RegistrationCode::hash('123456'), 'expires_at' => now()->subMinute()]);
        Account::factory()->create(['display_name' => 'PatrikT', 'email' => 'patrik@example.com']);

        $this->postJson('/api/auth/password/forgot', ['email' => 'patrik@example.com'])->assertAccepted();

        $this->assertDatabaseMissing('password_reset_codes', ['account_id' => $other->id]);
    }
}
