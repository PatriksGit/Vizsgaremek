<?php

namespace Tests\Feature\Http\Controllers\Management;

use App\Models\Account;
use App\Models\ManagementAction;
use App\Models\Rank;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Tests\Support\SignsInToManagement;
use Tests\TestCase;

/**
 * The staff log's values are cut at 255 characters, the column's size, not at 255 columns of display width, where
 * an emoji or a CJK letter counts as two: the end of a summary that fits would be lost.
 */
class WideRankNameLogTest extends TestCase
{
    use LazilyRefreshDatabase, SignsInToManagement;

    private function logAfterChangingEverything(string $letter): string
    {
        Rank::factory()->withPrices([362 => 999999, 363 => 999999, 364 => 999999, 365 => 999999])->create(['group' => 'archmage', 'name' => 'Archmage', 'color' => '#112233']);
        $this->signInAsManager(Account::factory()->withPassword('titkos-jelszo')->create(['display_name' => 'Boss']));

        $this->putJson('/api/management/ranks/archmage', [
            'name' => str_repeat($letter, 64), 'details' => 'changed', 'color' => null, 'season_ends_on' => '2027-12-26',
            'prices' => array_map(fn (int $days): array => ['days' => $days, 'runes' => 1000000], [358, 359, 360, 361]),
        ], self::FROM_WEBSITE)->assertOk();

        return (string) ManagementAction::query()->sole()->new_value;
    }

    public function test_a_wide_name_does_not_cut_the_log(): void
    {
        $log = $this->logAfterChangingEverything('🐉');

        $this->assertStringEndsWith('; Leírás', $log, 'Cut at '.mb_strlen($log).' characters of the 255.');
    }

    public function test_a_plain_name_of_the_same_length(): void
    {
        $this->assertStringEndsWith('; Leírás', $this->logAfterChangingEverything('a'));
    }
}
