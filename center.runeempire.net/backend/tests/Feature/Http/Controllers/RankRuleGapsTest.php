<?php

namespace Tests\Feature\Http\Controllers;

use App\Actions\CheckSellableGroup;
use App\Actions\FindRank;
use App\Models\Account;
use App\Models\Rank;
use App\Support\RankImages;
use Closure;
use Illuminate\Contracts\Filesystem\Filesystem;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Mockery;
use PHPUnit\Framework\Attributes\DataProvider;
use RuntimeException;
use Tests\Support\MakesRankUploads;
use Tests\Support\SignsInToManagement;
use Tests\TestCase;

/** Rules of the rank shop and its editor that no other test noticed when they were broken on purpose. */
class RankRuleGapsTest extends TestCase
{
    use LazilyRefreshDatabase, MakesRankUploads, SignsInToManagement;

    private function refusal(string $group): ?string
    {
        try {
            app(CheckSellableGroup::class)->handle($group);
        } catch (ValidationException $exception) {
            return $exception->getMessage();
        }

        return null;
    }

    public function test_an_inherited_group_one_over_the_maximum_weight_is_refused(): void
    {
        $max = (int) config('management.ranks.max_weight');
        $this->luckPermsGroup('caster', ['weight.10', 'group.helper']);
        $this->luckPermsGroup('helper', ['weight.'.($max + 1)]);

        $this->assertSame('Ez a csoport staff-jogot ad, nem adható el.', $this->refusal('caster'));
    }

    public function test_a_group_at_the_maximum_weight_may_be_inherited(): void
    {
        $this->luckPermsGroup('caster', ['weight.10', 'group.helper']);
        $this->luckPermsGroup('helper', ['weight.'.config('management.ranks.max_weight')]);

        $this->assertNull($this->refusal('caster'));
    }

    public function test_the_largest_of_a_groups_weights_counts_whatever_their_order(): void
    {
        $this->luckPermsGroup('caster', ['weight.10', 'weight.500']);
        $this->luckPermsGroup('sage', ['weight.500', 'weight.10']);

        $this->assertNotNull($this->refusal('caster'));
        $this->assertNotNull($this->refusal('sage'));
    }

    public function test_a_visitor_during_a_read_gets_the_last_good_answer(): void
    {
        config(['cache.default' => 'database']);
        Rank::factory()->create(['group' => 'caster', 'color' => null]);
        $during = null;
        $this->app->instance(FindRank::class, new class(function () use (&$during): void {
            $during = $this->getJson('/api/ranks')->assertOk()->json('data.0.color');
        }) extends FindRank
        {

            private int $reads = 0;

            public function __construct(private readonly Closure $meanwhile) {}

            public function shopDetails(array $groups): array
            {
                if (++$this->reads === 2) {
                    ($this->meanwhile)();
                }

                return ['weights' => ['caster' => 10], 'colors' => ['caster' => $this->reads === 1 ? '#111111' : '#222222']];
            }
        });

        $this->getJson('/api/ranks')->assertJsonPath('data.0.color', '#111111');
        $this->travel(2)->minutes();
        $this->getJson('/api/ranks')->assertJsonPath('data.0.color', '#222222');

        $this->assertSame('#111111', $during);
    }

    public function test_a_new_rank_has_its_luckperms_colour_at_once(): void
    {
        Rank::factory()->create(['group' => 'caster', 'color' => null]);
        $this->luckPermsGroup('sage', ['weight.12', 'meta.color.#AABBCC']);
        $this->getJson('/api/ranks')->assertOk();

        Rank::factory()->create(['group' => 'sage', 'color' => null]);

        $this->assertSame('#AABBCC', collect($this->getJson('/api/ranks')->json('data'))->firstWhere('group', 'sage')['color']);
    }

    public function test_a_rank_is_changed_on_its_locked_row(): void
    {
        $rank = Rank::factory()->create(['group' => 'caster']);
        $this->signInAsManager(Account::factory()->withPassword('titkos-jelszo')->create(['display_name' => 'Boss']));
        DB::enableQueryLog();

        $this->putJson('/api/management/ranks/caster', [
            'name' => 'Új', 'details' => $rank->details, 'color' => null, 'season_ends_on' => null, 'prices' => [['days' => 30, 'runes' => 1000]],
        ], self::FROM_WEBSITE)->assertOk();

        $this->assertTrue(collect(DB::getQueryLog())->contains(fn (array $query): bool => str_contains($query['query'], '`ranks`') && str_ends_with($query['query'], 'for update')));
    }

    public function test_a_write_that_breaks_off_leaves_no_part_behind(): void
    {
        $disk = Mockery::mock(Filesystem::class);
        $written = null;
        $disk->shouldReceive('putFileAs')->once()->andReturnUsing(function (string $path, mixed $file, string $name) use (&$written): never {
            $written = $name;

            throw new RuntimeException('No space left on device');
        });
        $disk->shouldReceive('delete')->once()->withArgs(function (string $name) use (&$written): bool {
            return $name === $written;
        });
        Storage::set(RankImages::DISK, $disk);

        $this->expectExceptionMessage('No space left on device');

        RankImages::store($this->gifFile(), 'gif');
    }

    /** @return array<string, array{string, array<string, mixed>}> */
    public static function refusedFields(): array
    {
        return [
            'prices keyed by name' => ['prices', ['prices' => ['first' => ['days' => 30, 'runes' => 1000]]]],
            'a price with an unknown key' => ['prices.0', ['prices' => [['days' => 30, 'runes' => 1000, 'discount' => 5]]]],
            'a season before 2000' => ['season_ends_on', ['season_ends_on' => '1999-12-31']],
        ];
    }

    /** @param  array<string, mixed>  $fields */
    #[DataProvider('refusedFields')]
    public function test_refused_fields(string $field, array $fields): void
    {
        Rank::factory()->create(['group' => 'caster']);
        $this->signInAsManager(Account::factory()->withPassword('titkos-jelszo')->create(['display_name' => 'Boss']));

        $this->putJson('/api/management/ranks/caster', $fields + [
            'name' => 'Caster', 'details' => 'x', 'color' => null, 'season_ends_on' => null, 'prices' => [['days' => 30, 'runes' => 1000]],
        ], self::FROM_WEBSITE)->assertUnprocessable()->assertJsonValidationErrors($field);
    }

    /** @return array<string, array{int, string, Closure(self): UploadedFile}> the status, the field and the file */
    public static function imagesAtTheLimits(): array
    {
        $exactly = fn (UploadedFile $file, int $bytes): int => $bytes - (int) $file->getSize();

        return [
            'the smallest GIF' => [200, 'gif', fn (self $t): UploadedFile => $t->gifFile(64, 64)],
            'a GIF one pixel too narrow' => [422, 'gif', fn (self $t): UploadedFile => $t->gifFile(63, 64)],
            'a GIF one pixel too low' => [422, 'gif', fn (self $t): UploadedFile => $t->gifFile(64, 63)],
            'the largest GIF' => [200, 'gif', fn (self $t): UploadedFile => $t->gifFile(2048, 2048, $exactly($t->gifFile(), 5120 * 1024))],
            'a GIF one pixel too wide' => [422, 'gif', fn (self $t): UploadedFile => $t->gifFile(2049, 2048)],
            'a GIF one pixel too high' => [422, 'gif', fn (self $t): UploadedFile => $t->gifFile(2048, 2049)],
            'a GIF one byte over 5 MB' => [422, 'gif', fn (self $t): UploadedFile => $t->gifFile(64, 64, $exactly($t->gifFile(), 5120 * 1024) + 1)],
            'the largest prefix' => [200, 'prefix', fn (self $t): UploadedFile => $t->pngFile(256, 256, $exactly($t->pngFile(), 64 * 1024))],
            'a prefix one pixel too wide' => [422, 'prefix', fn (self $t): UploadedFile => $t->pngFile(257, 256)],
            'a prefix one pixel too high' => [422, 'prefix', fn (self $t): UploadedFile => $t->pngFile(256, 257)],
            'a prefix one byte over 64 KB' => [422, 'prefix', fn (self $t): UploadedFile => $t->pngFile(12, 7, $exactly($t->pngFile(), 64 * 1024) + 1)],
        ];
    }

    /** @param  Closure(self): UploadedFile  $file */
    #[DataProvider('imagesAtTheLimits')]
    public function test_images_at_the_limits(int $status, string $field, Closure $file): void
    {
        Storage::fake(RankImages::DISK);
        Rank::factory()->create(['group' => 'caster']);
        $this->signInAsManager(Account::factory()->withPassword('titkos-jelszo')->create(['display_name' => 'Boss']));

        $this->post("/api/management/ranks/caster/{$field}", [$field => $file($this)], self::FROM_WEBSITE + ['Accept' => 'application/json'])->assertStatus($status);
    }
}
