<?php

namespace Tests\Feature\Http\Controllers\Management;

use App\Models\Account;
use App\Models\ManagementAction;
use App\Models\Rank;
use App\Models\RankPrice;
use App\Support\RankImages;
use Illuminate\Contracts\Filesystem\Filesystem;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use RuntimeException;
use Tests\Support\MakesRankUploads;
use Tests\Support\SignsInToManagement;
use Tests\TestCase;

/**
 * DELETE /api/management/ranks/{rank} (Rangok tool, 2026-11-30): staff
 * delete a rank for good; logged with its name, its generated images
 * deleted after the commit, the seeded and shared ones kept.
 */
class DeleteRankTest extends TestCase
{
    use LazilyRefreshDatabase, MakesRankUploads, SignsInToManagement;

    private Account $manager;

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake(RankImages::DISK);
        $this->manager = Account::factory()->withPassword('titkos-jelszo')->create(['display_name' => 'Boss']);
    }

    private function send(string $group = 'archmage'): TestResponse
    {
        return $this->deleteJson('/api/management/ranks/'.$group, [], self::FROM_WEBSITE);
    }

    /**
     * The archmage rank with a generated GIF and prefix really on the (fake) disk.
     */
    private function archmageWithImages(): Rank
    {
        return Rank::factory()->create([
            'group' => 'archmage', 'name' => 'Archmage',
            'gif_url' => RankImages::store($this->gifFile(), 'gif'),
            'prefix_url' => RankImages::store($this->pngFile(), 'png'),
        ]);
    }

    private function disk(): Filesystem
    {
        return Storage::disk(RankImages::DISK);
    }

    /**
     * Exactly these files are on the disk (by url or plain file name).
     *
     * @param  list<string|null>  $files
     */
    private function assertDiskHolds(array $files): void
    {
        $names = array_map(fn (?string $file): string => RankImages::fileOf($file) ?? (string) $file, $files);
        sort($names);
        $onDisk = $this->disk()->allFiles();
        sort($onDisk);

        $this->assertSame($names, $onDisk);
    }

    public function test_guard_applies(): void
    {
        $rank = $this->archmageWithImages();

        $this->send()->assertUnauthorized();

        $this->grantManagementPermission($this->manager);
        $this->logInOnWebsite($this->manager);

        $this->send()->assertForbidden()->assertJsonPath('code', 'management.sign_in_required');
        $this->assertModelExists($rank);
        $this->assertSame(0, ManagementAction::count());
        $this->assertDiskHolds([$rank->gif_url, $rank->prefix_url]);
    }

    public function test_deletes_the_rank_its_generated_files_and_logs(): void
    {
        $rank = $this->archmageWithImages();
        $this->assertDiskHolds([$rank->gif_url, $rank->prefix_url]);
        $this->signInAsManager($this->manager);

        $this->send()->assertNoContent();

        $this->assertModelMissing($rank);
        $this->assertDiskHolds([]);
        $this->assertDatabaseCount('management_actions', 1);
        $this->assertDatabaseHas('management_actions', [
            'action' => 'rank_deleted', 'manager_account_id' => $this->manager->id, 'manager_name' => 'Boss', 'manager_email' => 'boss@example.com',
            'target_account_id' => null, 'target_name' => 'archmage', 'old_value' => 'Archmage', 'new_value' => null,
        ]);
    }

    /**
     * The decoys carry the seeded files' own names on the disk: a delete that
     * took the url's last segment would remove them.
     */
    public function test_seeded_paths_are_left_alone(): void
    {
        Exceptions::fake();
        $this->disk()->put('archmage.gif', 'decoy');
        $this->disk()->put('archmage.png', 'decoy');
        $rank = Rank::factory()->create(['group' => 'archmage', 'gif_url' => '/ranks/archmage.gif', 'prefix_url' => '/rank_icons/archmage.png']);
        $this->signInAsManager($this->manager);

        $this->send()->assertNoContent();

        $this->assertModelMissing($rank);
        $this->assertDiskHolds(['archmage.gif', 'archmage.png']);
        Exceptions::assertNothingReported();
    }

    public function test_a_file_another_rank_uses_is_kept(): void
    {
        $rank = $this->archmageWithImages();
        Rank::factory()->create(['group' => 'sage', 'gif_url' => $rank->gif_url]);
        $this->signInAsManager($this->manager);

        $this->send()->assertNoContent();

        $this->assertDiskHolds([$rank->gif_url]);
        $this->assertSame($rank->gif_url, Rank::query()->where('group', 'sage')->value('gif_url'));
    }

    public function test_the_shop_no_longer_lists_it(): void
    {
        $this->archmageWithImages();
        Rank::factory()->create(['group' => 'sage']);
        $this->getJson('/api/ranks')->assertOk()->assertJsonCount(2, 'data');
        $this->signInAsManager($this->manager);

        $this->send()->assertNoContent();

        $this->getJson('/api/ranks')->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.group', 'sage');
    }

    /** The price rows go with the rank (the foreign key cascades); another rank keeps its own. */
    public function test_deleting_a_rank_removes_its_prices(): void
    {
        $rank = $this->archmageWithImages();
        $sage = Rank::factory()->create(['group' => 'sage']);
        $this->assertSame(2, RankPrice::query()->where('rank_id', $rank->id)->count());
        $this->signInAsManager($this->manager);

        $this->send()->assertNoContent();

        $this->assertSame(0, RankPrice::query()->where('rank_id', $rank->id)->count());
        $this->assertSame(2, RankPrice::query()->where('rank_id', $sage->id)->count());
    }

    public function test_deleting_twice_is_ranks_not_found(): void
    {
        $this->archmageWithImages();
        $this->signInAsManager($this->manager);

        $this->send()->assertNoContent();
        $this->send()->assertNotFound()->assertJsonPath('code', 'ranks.not_found');

        $this->assertSame(1, ManagementAction::count());
    }

    public function test_a_failed_log_row_keeps_the_rank_and_its_files(): void
    {
        Exceptions::fake();
        $rank = $this->archmageWithImages();
        $this->signInAsManager($this->manager);
        ManagementAction::creating(fn () => throw new RuntimeException('log down'));

        $this->send()->assertServerError();

        $this->assertModelExists($rank);
        $fresh = Rank::query()->firstOrFail();
        $this->assertSame($rank->gif_url, $fresh->gif_url);
        $this->assertSame($rank->prefix_url, $fresh->prefix_url);
        $this->assertDiskHolds([$rank->gif_url, $rank->prefix_url]);
    }
}
