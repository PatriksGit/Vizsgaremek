<?php

namespace Tests\Feature\Models;

use App\Models\ManagementAction;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Tests\TestCase;

/**
 * The staff log also holds rank rows (2026-11-30): they have no target
 * account, and their target_name is a LuckPerms group (up to 64 characters).
 */
class ManagementActionTest extends TestCase
{
    use LazilyRefreshDatabase;

    public function test_a_rank_row_has_no_target_account_and_a_64_character_target(): void
    {
        $group = str_repeat('a', 64);

        $action = ManagementAction::factory()->forRank($group)->create();

        $row = ManagementAction::query()->findOrFail($action->id);
        $this->assertNull($row->target_account_id);
        $this->assertSame($group, $row->target_name);
        $this->assertSame(ManagementAction::RANK_CREATED, $row->action);
    }
}
