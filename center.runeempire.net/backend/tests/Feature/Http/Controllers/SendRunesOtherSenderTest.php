<?php

namespace Tests\Feature\Http\Controllers;

use App\Models\Account;
use App\Support\PluginDatabase;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Tests\TestCase;

/** A transfer id belongs to the one who sent it: another player's, with the same amount and receiver, is not answered as done. */
class SendRunesOtherSenderTest extends TestCase
{
    use LazilyRefreshDatabase;

    public function test_the_id_of_another_senders_transfer_is_refused(): void
    {
        Account::factory()->create(['display_name' => 'Alex']);
        $body = ['recipient' => 'Alex', 'amount' => 500, 'transfer_id' => fake()->uuid()];
        [$steve, $third] = array_map(function (string $name): Account {
            $account = Account::factory()->create(['display_name' => $name]);
            PluginDatabase::table('runepoints', 'balances')->insert(['uuid' => $account->uuid, 'name' => $name, 'points' => 1500]);

            return $account;
        }, ['Steve', 'Third']);
        $this->actingAs($steve)->postJson('/api/me/rune-transfers', $body, self::FROM_WEBSITE)->assertCreated();

        $this->actingAs($third)->postJson('/api/me/rune-transfers', $body, self::FROM_WEBSITE)->assertUnprocessable()->assertJsonValidationErrors('transfer_id');

        $this->assertSame(1500, (int) PluginDatabase::table('runepoints', 'balances')->where('uuid', $third->uuid)->value('points'));
    }
}
