<?php

namespace Tests\Feature\Http\Controllers\Auth;

use App\Actions\ChangeAccountEmail;
use App\Models\Account;
use App\Models\PasswordResetCode;
use Closure;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * Someone holds a verified reset code (talked out of the player, or mailed to the old address). The player changes
 * the password, or staff change the address, while the thief's last step is between its check and its save (an
 * argon2 hash is made in between). The rule: such a permission must stop working.
 */
class AccountChangedDuringAResetTest extends TestCase
{
    use LazilyRefreshDatabase;

    private const int ROUNDS = 10;

    /** @return array<string, array{string}> */
    public static function changes(): array
    {
        return ['the player changes the password' => ['password'], 'staff change the address' => ['email']];
    }

    /** What the other request commits: ChangePasswordController's UPDATE, or the whole staff action. */
    private function change(string $what, Account $account): void
    {
        if ($what === 'password') {
            DB::connection('global')->table('accounts')->where('id', $account->id)->update(['password_hash' => Hash::make('a-jatekos-uj-jelszava')]);

            return;
        }

        $manager = Account::factory()->create();
        app(ChangeAccountEmail::class)->handle($manager, 'boss@example.com', $account->fresh(), "new{$account->id}@example.com");
    }

    /** One round; whether the thief's password stands at the end. */
    private function thiefWins(int $round, ?Closure $meanwhile): bool
    {
        $account = Account::factory()->withPassword('regi-jelszo')->create(['display_name' => "Jatekos{$round}", 'email' => "old{$round}@example.com"]);
        PasswordResetCode::factory()->forAccount($account)->withCode('123456')->create();
        $this->withServerVariables(['REMOTE_ADDR' => "198.51.100.{$round}"]);
        $this->asBrowserWithSession('')->postJson('/api/auth/password/forgot/verify', ['email' => $account->email, 'code' => '123456'], self::FROM_WEBSITE)->assertOk();
        $thief = $this->lastSessionId();

        // The first moment after ResetPasswordController's own check: its delete of the account's codes.
        $done = false;
        DB::listen(function ($query) use (&$done, $meanwhile, $account): void {
            if (! $done && $meanwhile !== null && str_starts_with($query->sql, 'delete from `password_reset_codes`')) {
                $done = true;
                $meanwhile($account);
            }
        });

        $this->asBrowserWithSession($thief)->postJson('/api/auth/password/reset', ['password' => 'a-tolvaj-jelszava', 'password_confirmation' => 'a-tolvaj-jelszava'], self::FROM_WEBSITE);
        $this->assertSame($meanwhile !== null, $done);

        return Hash::check('a-tolvaj-jelszava', $account->fresh()->password_hash);
    }

    #[DataProvider('changes')]
    public function test_the_change_made_meanwhile_stays(string $what): void
    {
        $wins = 0;

        foreach (range(1, self::ROUNDS) as $round) {
            $wins += (int) $this->thiefWins($round, fn (Account $account) => $this->change($what, $account));
        }

        $this->assertSame(0, $wins, "the thief's password stands after the change in {$wins}/".self::ROUNDS.' rounds');
    }

    /** The same path with nothing in between: a normal reset. */
    public function test_a_reset_alone_is_saved(): void
    {
        $this->assertTrue($this->thiefWins(1, null));
    }
}
