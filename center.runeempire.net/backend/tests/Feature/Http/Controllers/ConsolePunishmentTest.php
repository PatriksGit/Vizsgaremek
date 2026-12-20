<?php

namespace Tests\Feature\Http\Controllers;

use App\Actions\FindPunishments;
use App\Models\Account;
use App\Support\PluginDatabase;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Tests\TestCase;

/**
 * A ban given from the server console. LiteBans writes its `console_sender_name` (config.yml, `Console`
 * on every server of the network) into banned_by_name, not NULL.
 */
class ConsolePunishmentTest extends TestCase
{
    use LazilyRefreshDatabase;

    /** @return list<string> who gave it: on the overview, on the profile, on the staff page */
    private function issuersShown(string $uuid, string $name): array
    {
        $player = Account::factory()->create(['display_name' => 'PatrikT']);
        PluginDatabase::table('litebans', 'litebans_bans')->insert([
            'uuid' => $player->uuid, 'reason' => 'Csalás', 'banned_by_uuid' => $uuid, 'banned_by_name' => $name,
            'time' => now()->getTimestampMs(), 'until' => -1, 'silent' => 0, 'ipban' => 0, 'active' => 1,
        ]);
        $this->actingAs($player->fresh(), 'web');

        return [
            $this->getJson('/api/me/stats', self::FROM_WEBSITE)->assertOk()->json('data.punishment.issued_by'),
            $this->getJson('/api/players/PatrikT/stats', self::FROM_WEBSITE)->assertOk()->json('data.punishment.issued_by'),
            app(FindPunishments::class)->handle($player)[0]['issued_by'],
        ];
    }

    public function test_the_console_is_named_in_hungarian(): void
    {
        $this->assertSame(['Konzol', 'Konzol', 'Konzol'], $this->issuersShown('CONSOLE', 'Console'), 'a console ban is shown as given by');
    }

    public function test_a_staff_member_is_named(): void
    {
        $this->assertSame(['Strix7956', 'Strix7956', 'Strix7956'], $this->issuersShown('aaaaaaaa-0000-0000-0000-000000000000', 'Strix7956'));
    }
}
