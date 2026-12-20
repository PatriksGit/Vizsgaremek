<?php

namespace Tests\Feature\Http\Controllers\Management;

use App\Models\Account;
use App\Models\ManagementAction;
use App\Models\Manager;
use App\Models\Rank;
use App\Models\RankPrice;
use App\Support\PluginDatabase;
use Illuminate\Database\DeadlockException;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Tests\Support\SignsInToManagement;
use Tests\TestCase;

/**
 * Two managers saving the prices of two neighbouring ranks at once deadlock on the gap between their rank_prices rows
 *. MySQL ends one of them; its save must be tried again.
 * The deadlock itself is raised here where MySQL answers it: at the insert after the delete.
 * No per-test transaction: Laravel never retries a nested one.
 */
class RankSaveAfterADeadlockTest extends TestCase
{
    use LazilyRefreshDatabase, SignsInToManagement;

    /** @var array<int, string> */
    protected $connectionsToTransact = [];

    private function save(bool $deadlock): void
    {
        $manager = Account::factory()->withPassword('titkos-jelszo')->create(['display_name' => 'HoltpontBoss']);
        $rank = Rank::factory()->create(['group' => 'holtpont', 'name' => 'Holtpont']);
        $this->signInAsManager($manager, 'holtpont@example.com');
        RankPrice::creating(function () use (&$deadlock): void {
            if ($deadlock) {
                $deadlock = false;

                throw new DeadlockException('Deadlock found when trying to get lock');
            }
        });

        try {
            $answer = $this->putJson('/api/management/ranks/holtpont', [
                'name' => 'Holtpont', 'details' => $rank->details, 'color' => null, 'season_ends_on' => null, 'prices' => [['days' => 7, 'runes' => 300]],
            ], self::FROM_WEBSITE);

            $this->assertSame(200, $answer->status(), 'The manager\'s save was lost to the other one\'s.');
            $this->assertSame([[7, 300]], $rank->prices()->get()->map(fn (RankPrice $price): array => [$price->days, $price->runes])->all());
            $this->assertSame(1, ManagementAction::query()->where('target_name', 'holtpont')->count());
        } finally {
            ManagementAction::query()->where('target_name', 'holtpont')->delete();
            $rank->delete();
            Manager::query()->where('email', 'holtpont@example.com')->delete();
            PluginDatabase::table('luckperms', 'luckperms_user_permissions')->where('uuid', $manager->uuid)->delete();
            $manager->delete();
        }
    }

    public function test_a_save_ended_by_a_deadlock_is_tried_again(): void
    {
        $this->save(true);
    }

    public function test_a_save_without_a_deadlock_stands(): void
    {
        $this->save(false);
    }
}
