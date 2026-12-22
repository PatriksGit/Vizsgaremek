<?php

namespace Tests\Feature\Http\Controllers\Auth;

use App\Models\Account;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * Someone who knows the old password and is logged in sends a password change just before the owner's own
 * change (or reset) is saved. The old password was right when it was checked, the write lands after the owner's.
 */
class AccountChangedDuringAPasswordChangeTest extends TestCase
{
    use LazilyRefreshDatabase;

    private function thiefChangesThePassword(): TestResponse
    {
        $this->postJson('/api/auth/login', ['username' => 'PatrikT', 'password' => 'regi-jelszo'], self::FROM_WEBSITE)->assertOk();

        return $this->asBrowserWithSession($this->lastSessionId())->putJson('/api/auth/password', [
            'current_password' => 'regi-jelszo', 'password' => 'a-tolvaj-jelszava', 'password_confirmation' => 'a-tolvaj-jelszava',
        ], self::FROM_WEBSITE);
    }

    /** @param  array<string, string>  $columns  what another request saves after the old password was checked, before the new one is written */
    private function changedMeanwhile(Account $account, array $columns): TestResponse
    {
        $saved = false;
        // The controller's first query comes right after the check.
        DB::listen(function (QueryExecuted $query) use ($account, $columns, &$saved): void {
            if (! $saved && str_starts_with($query->sql, 'delete from `password_reset_codes`')) {
                $saved = true;
                DB::connection('global')->table('accounts')->where('id', $account->id)->update($columns);
            }
        });
        $answer = $this->thiefChangesThePassword();
        $this->assertTrue($saved);

        return $answer;
    }

    public function test_the_owners_new_password_stays(): void
    {
        $account = Account::factory()->withPassword('regi-jelszo')->create(['display_name' => 'PatrikT']);

        $this->changedMeanwhile($account, ['password_hash' => Hash::make('a-tulaj-uj-jelszava')])
            ->assertUnprocessable()->assertJsonValidationErrorFor('current_password');

        $this->assertTrue(Hash::check('a-tulaj-uj-jelszava', $account->fresh()->password_hash));
    }

    /** Staff change the address because the account's old one is in the wrong hands: nothing is saved on top of that. */
    public function test_an_address_changed_by_staff_stops_the_change(): void
    {
        $account = Account::factory()->withPassword('regi-jelszo')->create(['display_name' => 'PatrikT']);

        $this->changedMeanwhile($account, ['email' => 'uj@example.com'])->assertUnprocessable();

        $this->assertSame('uj@example.com', $account->fresh()->email);
        $this->assertTrue(Hash::check('regi-jelszo', $account->fresh()->password_hash));
    }

    public function test_a_change_alone_is_saved(): void
    {
        $account = Account::factory()->withPassword('regi-jelszo')->create(['display_name' => 'PatrikT']);

        $this->thiefChangesThePassword()->assertNoContent();
        $this->assertTrue(Hash::check('a-tolvaj-jelszava', $account->fresh()->password_hash));
    }
}
