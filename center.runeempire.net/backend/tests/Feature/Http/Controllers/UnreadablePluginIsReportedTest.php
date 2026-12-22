<?php

namespace Tests\Feature\Http\Controllers;

use App\Models\Account;
use App\Support\PluginDatabase;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Exceptions;
use Tests\TestCase;

/** The page still opens without the unreadable plugin's part, so the report is the only sign of the fault. */
class UnreadablePluginIsReportedTest extends TestCase
{
    use LazilyRefreshDatabase;

    public function test_a_plugin_that_cannot_be_read_is_reported(): void
    {
        $account = Account::factory()->create(['display_name' => 'PatrikT']);
        PluginDatabase::table('runefriends', 'friendships')->insert([
            'player_a' => $account->uuid, 'player_b' => Account::offlineUuid('Barat'), 'created_at' => '2026-11-01 12:00:00',
        ]);
        config(['database.plugins.luckperms' => 'center_missing_test']);

        foreach (['/api/me/stats', '/api/me/friends'] as $path) {
            Exceptions::fake();
            $this->actingAs($account, 'web')->getJson($path, self::FROM_WEBSITE)->assertOk();
            Exceptions::assertReported(QueryException::class);
        }
    }
}
