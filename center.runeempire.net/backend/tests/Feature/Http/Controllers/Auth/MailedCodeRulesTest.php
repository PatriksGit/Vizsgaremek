<?php

namespace Tests\Feature\Http\Controllers\Auth;

use App\Actions\StartPasswordReset;
use App\Models\Account;
use App\Models\PasswordResetCode;
use App\Models\PendingRegistration;
use App\Support\PasswordResetGuesses;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Notifications\Events\NotificationSending;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Exceptions;
use Tests\TestCase;

/**
 * Rules of the mailed codes that no test held: each test here goes red when its rule is taken out of the code.
 */
class MailedCodeRulesTest extends TestCase
{
    use LazilyRefreshDatabase;

    /** Whether the code rows of this table were read with a row lock while the callback ran. */
    private function readsLocked(string $table, callable $request): bool
    {
        DB::connection()->enableQueryLog();
        $request();
        $reads = array_filter(DB::connection()->getQueryLog(), fn (array $query): bool => str_starts_with($query['query'], "select * from `{$table}`"));
        $this->assertCount(1, $reads);

        return str_ends_with(array_values($reads)[0]['query'], 'for update');
    }

    /** Without the lock, wrong codes sent at once read the same attempt count and only one of them is counted. */
    public function test_registration_guesses_are_counted_on_locked_rows(): void
    {
        PendingRegistration::factory()->create(['email' => 'patrik@example.com']);

        $this->assertTrue($this->readsLocked('pending_registrations', fn () => $this->postJson('/api/auth/register/verify', ['email' => 'patrik@example.com', 'code' => '654321'])->assertUnprocessable()));
    }

    public function test_reset_guesses_are_counted_on_the_locked_row(): void
    {
        PasswordResetCode::factory()->forAccount(Account::factory()->create(['email' => 'patrik@example.com']))->create();

        $this->assertTrue($this->readsLocked('password_reset_codes', fn () => $this->postJson('/api/auth/password/forgot/verify', ['email' => 'patrik@example.com', 'code' => '654321'], self::FROM_WEBSITE)->assertUnprocessable()));
    }

    /** Another device types a code that ran out, while someone else's registration of the address still lives. */
    public function test_an_expired_code_is_refused_from_another_device_while_another_registration_lives(): void
    {
        PendingRegistration::factory()->expired()->withCode('123456')->create(['email' => 'patrik@example.com']);
        PendingRegistration::factory()->withCode('654321')->create(['email' => 'patrik@example.com']);

        $this->postJson('/api/auth/register/verify', ['email' => 'patrik@example.com', 'code' => '123456'])->assertUnprocessable();
        $this->assertDatabaseCount('accounts', 0, 'global');
    }

    /** Staff begin to change the address (they hold its lock) while the code is mailed: it must not be stored. */
    public function test_a_code_is_not_stored_while_the_address_is_being_changed(): void
    {
        Exceptions::fake();
        $account = Account::factory()->create(['email' => 'patrik@example.com']);
        Event::listen(NotificationSending::class, function () use ($account): void {
            $this->assertTrue(StartPasswordReset::addressLock($account->id)->get());
        });

        $this->postJson('/api/auth/password/forgot', ['email' => 'patrik@example.com'])->assertServiceUnavailable();
        $this->assertDatabaseCount('password_reset_codes', 0);
    }

    /** The budget of wrong reset codes is a day's, not an hour's. */
    public function test_spent_reset_guesses_come_back_after_a_day(): void
    {
        $account = Account::factory()->create(['email' => 'patrik@example.com']);

        foreach (range(1, 10) as $ignored) {
            PasswordResetGuesses::count($account->id);
        }

        $this->travel(23)->hours();
        $this->postJson('/api/auth/password/forgot', ['email' => 'patrik@example.com'])->assertTooManyRequests()->assertJsonPath('code', 'auth.reset_guesses_spent');
        $this->travel(2)->hours();
        $this->postJson('/api/auth/password/forgot', ['email' => 'patrik@example.com'])->assertAccepted();
    }
}
