<?php

namespace Tests\Feature\Http\Controllers;

use App\Models\Rank;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Exceptions;
use Tests\Support\MakesRankUploads;
use Tests\TestCase;

/** LuckPerms cannot be read; a manager deletes a rank meanwhile. The other ranks must keep their last known order and colours. */
class RankDeletedDuringALuckPermsOutageTest extends TestCase
{
    use LazilyRefreshDatabase, MakesRankUploads;

    /** @return list<array{string, string|null}> */
    private function shop(bool $deleted): array
    {
        config(['cache.default' => 'database']);
        Exceptions::fake();
        foreach (['dragon' => 15, 'caster' => 10, 'sage' => 12] as $group => $weight) {
            Rank::factory()->create(['group' => $group, 'sort_order' => 100 - $weight]);
            $this->luckPermsGroup($group, ["weight.{$weight}", 'meta.color.#AABBCC']);
        }
        $this->getJson('/api/ranks')->assertOk()->assertJsonPath('data.*.group', ['caster', 'sage', 'dragon']);
        $this->travel(2)->minutes();
        config(['database.plugins.luckperms' => 'center_missing_test']);
        if ($deleted) {
            Rank::query()->where('group', 'sage')->delete();
        }

        return collect($this->getJson('/api/ranks')->assertOk()->json('data'))->where('group', '!=', 'sage')
            ->map(fn (array $rank): array => [$rank['group'], $rank['color']])->values()->all();
    }

    public function test_the_other_ranks_keep_their_order_and_colours(): void
    {
        $this->assertSame([['caster', '#AABBCC'], ['dragon', '#AABBCC']], $this->shop(true));
    }

    public function test_an_outage_alone_keeps_them_too(): void
    {
        $this->assertSame([['caster', '#AABBCC'], ['dragon', '#AABBCC']], $this->shop(false));
    }
}
