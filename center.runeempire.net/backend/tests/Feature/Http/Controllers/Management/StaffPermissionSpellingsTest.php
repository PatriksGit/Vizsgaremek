<?php

namespace Tests\Feature\Http\Controllers\Management;

use App\Models\Account;
use App\Models\Rank;
use App\Support\RankImages;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Storage;
use PHPUnit\Framework\Attributes\TestWith;
use Tests\Support\MakesRankUploads;
use Tests\Support\SignsInToManagement;
use Tests\TestCase;

/** A group that gives staff permissions in LuckPerms' other spellings cannot be put on sale (POST /api/management/ranks). */
class StaffPermissionSpellingsTest extends TestCase
{
    use LazilyRefreshDatabase, MakesRankUploads, SignsInToManagement;

    private function create(string $node): int
    {
        Storage::fake(RankImages::DISK);
        $this->signInAsManager(Account::factory()->withPassword('titkos-jelszo')->create(['display_name' => 'Boss']));
        $this->luckPermsGroup('caster', ['weight.10', $node]);

        return $this->post('/api/management/ranks', $this->rankFields(), self::FROM_WEBSITE + ['Accept' => 'application/json'])->status();
    }

    #[TestWith(["'*'"])]
    #[TestWith(['r=.*'])]
    #[TestWith(['{luckperms,essentials}.*'])]
    public function test_the_group_cannot_be_put_on_sale(string $node): void
    {
        $this->assertSame([422, 0], [$this->create($node), Rank::query()->count()], "A rank giving {$node} was created.");
    }

    public function test_the_plain_wildcard_is_refused(): void
    {
        $this->assertSame([422, 0], [$this->create('*'), Rank::query()->count()]);
    }
}
