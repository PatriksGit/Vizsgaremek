<?php

namespace Tests\Feature\Http\Controllers\Management;

use App\Actions\ChangeRankImage;
use App\Exceptions\Ranks\RankNotFound;
use App\Models\Account;
use App\Models\ManagementAction;
use App\Models\Rank;
use App\Support\RankImages;
use Closure;
use Illuminate\Contracts\Filesystem\Filesystem;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\DataProvider;
use RuntimeException;
use Tests\Support\MakesRankUploads;
use Tests\Support\SignsInToManagement;
use Tests\TestCase;

/**
 * POST /api/management/ranks/{rank}/gif, POST and DELETE .../prefix
 * (Rangok tool, 2026-11-30): staff replace a rank's banner GIF, replace or
 * remove its prefix image; logged without values, the replaced generated
 * file deleted after the commit, nothing new left behind when it fails.
 */
class ChangeRankImageTest extends TestCase
{
    use LazilyRefreshDatabase, MakesRankUploads, SignsInToManagement;

    private const string NEW_URL = '#\A/api/rank-images/[a-f0-9]{32}\.(gif|png)\z#';

    private Account $manager;

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake(RankImages::DISK);
        $this->manager = Account::factory()->withPassword('titkos-jelszo')->create(['display_name' => 'Boss']);
    }

    /**
     * Uploads a file to POST /api/management/ranks/{group}/{image} (multipart).
     *
     * @param  array<string, mixed>  $body
     */
    private function send(string $image, array $body, string $group = 'archmage'): TestResponse
    {
        return $this->post("/api/management/ranks/{$group}/{$image}", $body, self::FROM_WEBSITE + ['Accept' => 'application/json']);
    }

    private function removePrefix(string $group = 'archmage'): TestResponse
    {
        return $this->deleteJson("/api/management/ranks/{$group}/prefix", [], self::FROM_WEBSITE);
    }

    private function removeGif(string $group = 'archmage'): TestResponse
    {
        return $this->deleteJson("/api/management/ranks/{$group}/gif", [], self::FROM_WEBSITE);
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    private function archmage(array $attributes = []): Rank
    {
        return Rank::factory()->create($attributes + ['group' => 'archmage', 'name' => 'Archmage']);
    }

    /**
     * A generated image really on the (fake) disk, as an upload left it; its url.
     */
    private function storedGif(): string
    {
        return RankImages::store($this->gifFile(), 'gif');
    }

    private function storedPng(): string
    {
        return RankImages::store($this->pngFile(), 'png');
    }

    private function disk(): Filesystem
    {
        return Storage::disk(RankImages::DISK);
    }

    /**
     * Exactly these files are on the disk (by url or plain file name).
     *
     * @param  list<string>  $files
     */
    private function assertDiskHolds(array $files): void
    {
        $names = array_map(fn (string $file): string => RankImages::fileOf($file) ?? $file, $files);
        sort($names);
        $onDisk = $this->disk()->allFiles();
        sort($onDisk);

        $this->assertSame($names, $onDisk);
    }

    public function test_guard_applies(): void
    {
        $gifUrl = $this->storedGif();
        $prefixUrl = $this->storedPng();
        $this->archmage(['gif_url' => $gifUrl, 'prefix_url' => $prefixUrl]);
        $routes = [
            fn (): TestResponse => $this->send('gif', ['gif' => $this->gifFile()]),
            fn (): TestResponse => $this->send('prefix', ['prefix' => $this->pngFile()]),
            fn (): TestResponse => $this->removePrefix(),
            fn (): TestResponse => $this->removeGif(),
        ];

        foreach ($routes as $route) {
            $route()->assertUnauthorized();
        }

        $this->grantManagementPermission($this->manager);
        $this->logInOnWebsite($this->manager);

        foreach ($routes as $route) {
            $route()->assertForbidden()->assertJsonPath('code', 'management.sign_in_required');
        }

        $rank = Rank::query()->firstOrFail();
        $this->assertSame($gifUrl, $rank->gif_url);
        $this->assertSame($prefixUrl, $rank->prefix_url);
        $this->assertSame(0, ManagementAction::count());
        $this->assertDiskHolds([$gifUrl, $prefixUrl]);
    }

    public function test_replaces_the_gif_and_deletes_the_old_generated_file(): void
    {
        $oldUrl = $this->storedGif();
        $this->archmage(['gif_url' => $oldUrl]);
        $this->signInAsManager($this->manager);
        $gif = $this->gifFile(800, 300);

        $response = $this->send('gif', ['gif' => $gif])->assertOk()
            ->assertJsonPath('data.group', 'archmage')
            ->assertJsonPath('data.name', 'Archmage');

        $newUrl = (string) $response->json('data.gif_url');
        $this->assertMatchesRegularExpression(self::NEW_URL, $newUrl);
        $this->assertStringEndsWith('.gif', $newUrl);
        $this->assertNotSame($oldUrl, $newUrl);
        $this->assertSame($newUrl, Rank::query()->value('gif_url'));
        $this->assertDiskHolds([$newUrl]);
        $this->assertSame(file_get_contents($gif->getPathname()), $this->disk()->get((string) RankImages::fileOf($newUrl)));

        $this->assertDatabaseCount('management_actions', 1);
        $this->assertDatabaseHas('management_actions', [
            'action' => 'rank_gif_changed', 'manager_account_id' => $this->manager->id, 'manager_name' => 'Boss', 'manager_email' => 'boss@example.com',
            'target_account_id' => null, 'target_name' => 'archmage', 'old_value' => null, 'new_value' => null,
        ]);
    }

    /**
     * The decoy is the seeded file's own name on the disk: a delete that took
     * the url's last segment would remove it.
     */
    public function test_a_seeded_gif_path_is_replaced_but_never_deleted(): void
    {
        Exceptions::fake();
        $this->disk()->put('caster.gif', 'decoy');
        $this->archmage(['group' => 'caster', 'gif_url' => '/ranks/caster.gif']);
        $this->signInAsManager($this->manager);

        $newUrl = (string) $this->send('gif', ['gif' => $this->gifFile()], 'caster')->assertOk()->json('data.gif_url');

        $this->assertMatchesRegularExpression(self::NEW_URL, $newUrl);
        $this->assertSame($newUrl, Rank::query()->value('gif_url'));
        $this->assertDiskHolds(['caster.gif', $newUrl]);
        Exceptions::assertNothingReported();
    }

    public function test_an_old_file_another_rank_still_uses_is_kept(): void
    {
        $sharedUrl = $this->storedGif();
        $this->archmage(['gif_url' => $sharedUrl]);
        Rank::factory()->create(['group' => 'sage', 'gif_url' => $sharedUrl]);
        $this->signInAsManager($this->manager);

        $newUrl = (string) $this->send('gif', ['gif' => $this->gifFile()])->assertOk()->json('data.gif_url');

        $this->assertDiskHolds([$sharedUrl, $newUrl]);
        $this->assertSame($sharedUrl, Rank::query()->where('group', 'sage')->value('gif_url'));
    }

    public function test_a_failed_log_row_keeps_the_old_gif_and_drops_the_new_one(): void
    {
        Exceptions::fake();
        $oldUrl = $this->storedGif();
        $this->archmage(['gif_url' => $oldUrl]);
        $this->signInAsManager($this->manager);
        ManagementAction::creating(fn () => throw new RuntimeException('log down'));

        $this->send('gif', ['gif' => $this->gifFile(800, 300)])->assertServerError();

        $this->assertSame($oldUrl, Rank::query()->value('gif_url'));
        $this->assertDiskHolds([$oldUrl]);
    }

    public function test_replaces_and_removes_the_prefix(): void
    {
        $oldUrl = $this->storedPng();
        $this->archmage(['gif_url' => '/ranks/archmage.gif', 'prefix_url' => $oldUrl]);
        $this->signInAsManager($this->manager);
        $png = $this->pngFile(20, 9);

        $newUrl = (string) $this->send('prefix', ['prefix' => $png])->assertOk()->json('data.prefix_url');

        $this->assertMatchesRegularExpression(self::NEW_URL, $newUrl);
        $this->assertStringEndsWith('.png', $newUrl);
        $this->assertSame($newUrl, Rank::query()->value('prefix_url'));
        $this->assertDiskHolds([$newUrl]);
        $this->assertSame(file_get_contents($png->getPathname()), $this->disk()->get((string) RankImages::fileOf($newUrl)));

        $this->removePrefix()->assertOk()
            ->assertJsonPath('data.prefix_url', null)
            ->assertJsonPath('data.gif_url', '/ranks/archmage.gif');

        $this->assertNull(Rank::query()->value('prefix_url'));
        $this->assertDiskHolds([]);
        $this->assertSame(2, ManagementAction::query()->where([
            'action' => 'rank_prefix_changed', 'target_account_id' => null, 'target_name' => 'archmage', 'old_value' => null, 'new_value' => null,
        ])->count());
        $this->assertSame(2, ManagementAction::count());
    }

    public function test_the_gif_can_be_removed(): void
    {
        $oldUrl = $this->storedGif();
        $this->archmage(['gif_url' => $oldUrl, 'prefix_url' => '/rank_icons/archmage.png']);
        $this->signInAsManager($this->manager);

        $this->removeGif()->assertOk()
            ->assertJsonPath('data.gif_url', null)
            ->assertJsonPath('data.prefix_url', '/rank_icons/archmage.png');

        $this->assertNull(Rank::query()->value('gif_url'));
        $this->assertDiskHolds([]);
        $this->assertSame(1, ManagementAction::count());
        $this->assertDatabaseHas('management_actions', [
            'action' => 'rank_gif_changed', 'manager_account_id' => $this->manager->id, 'manager_name' => 'Boss', 'manager_email' => 'boss@example.com',
            'target_account_id' => null, 'target_name' => 'archmage', 'old_value' => null, 'new_value' => null,
        ]);
    }

    public function test_removing_a_seeded_gif_deletes_no_file(): void
    {
        Exceptions::fake();
        $this->disk()->put('caster.gif', 'decoy');
        $this->archmage(['group' => 'caster', 'gif_url' => '/ranks/caster.gif']);
        $this->signInAsManager($this->manager);

        $this->removeGif('caster')->assertOk()->assertJsonPath('data.gif_url', null);

        $this->assertNull(Rank::query()->value('gif_url'));
        $this->assertDiskHolds(['caster.gif']);
        $this->assertSame(1, ManagementAction::count());
        Exceptions::assertNothingReported();
    }

    public function test_removing_a_gif_the_rank_does_not_have_changes_nothing(): void
    {
        $this->archmage(['gif_url' => null]);
        $this->signInAsManager($this->manager);

        $this->removeGif()->assertOk()->assertJsonPath('data.gif_url', null);

        $this->assertSame(0, ManagementAction::count());
    }

    public function test_removing_the_gif_of_an_unknown_rank_is_not_found(): void
    {
        $this->signInAsManager($this->manager);

        $this->removeGif('nincs')->assertNotFound()->assertJsonPath('code', 'ranks.not_found');
    }

    public function test_removing_a_missing_prefix_writes_no_row(): void
    {
        $this->archmage();
        $this->signInAsManager($this->manager);

        $this->removePrefix()->assertOk()->assertJsonPath('data.prefix_url', null);

        $this->assertSame(0, ManagementAction::count());
    }

    /**
     * Each row: the route's image, the field that must fail, the body (built
     * in the test: a data provider cannot make files), and the expected message.
     *
     * @return array<string, array{string, string, Closure(self): array<string, mixed>, string}>
     */
    public static function invalidBodies(): array
    {
        return [
            'gif missing' => ['gif', 'gif', fn (self $t): array => [], 'GIF megadása kötelező.'],
            'gif with PNG bytes' => ['gif', 'gif', fn (self $t): array => ['gif' => $t->pngFile(name: 'x.gif')], 'A banner csak GIF fájl lehet.'],
            'gif 63 px wide' => ['gif', 'gif', fn (self $t): array => ['gif' => $t->gifFile(63, 256)], 'A GIF oldalai 64 és 2048 képpont közöttiek lehetnek.'],
            'gif 2049 px high' => ['gif', 'gif', fn (self $t): array => ['gif' => $t->gifFile(640, 2049)], 'A GIF oldalai 64 és 2048 képpont közöttiek lehetnek.'],
            'gif over 5 MB' => ['gif', 'gif', fn (self $t): array => ['gif' => $t->gifFile(padBytes: 5 * 1024 * 1024 + 1024)], 'A GIF legfeljebb 5 MB lehet.'],
            'gif over the PHP upload limit' => ['gif', 'gif', fn (self $t): array => ['gif' => new UploadedFile($t->gifFile()->getPathname(), 'banner.gif', 'image/gif', UPLOAD_ERR_INI_SIZE, true)], 'GIF feltöltése nem sikerült, valószínűleg túl nagy a fájl.'],
            'prefix missing' => ['prefix', 'prefix', fn (self $t): array => [], 'Prefix kép megadása kötelező.'],
            'prefix with GIF bytes' => ['prefix', 'prefix', fn (self $t): array => ['prefix' => $t->gifFile(12, 7, name: 'x.png')], 'A prefix kép csak PNG fájl lehet.'],
            'prefix 257 px wide' => ['prefix', 'prefix', fn (self $t): array => ['prefix' => $t->pngFile(257, 7)], 'A prefix kép oldalai 1 és 256 képpont közöttiek lehetnek.'],
            'prefix over 64 KiB' => ['prefix', 'prefix', fn (self $t): array => ['prefix' => $t->pngFile(padBytes: 64 * 1024 + 1024)], 'A prefix kép legfeljebb 64 KB lehet.'],
            'prefix over the PHP upload limit' => ['prefix', 'prefix', fn (self $t): array => ['prefix' => new UploadedFile($t->pngFile()->getPathname(), 'prefix.png', 'image/png', UPLOAD_ERR_INI_SIZE, true)], 'Prefix kép feltöltése nem sikerült, valószínűleg túl nagy a fájl.'],
        ];
    }

    /**
     * @param  Closure(self): array<string, mixed>  $body
     */
    #[DataProvider('invalidBodies')]
    public function test_validation(string $image, string $field, Closure $body, string $message): void
    {
        $gifUrl = $this->storedGif();
        $prefixUrl = $this->storedPng();
        $this->archmage(['gif_url' => $gifUrl, 'prefix_url' => $prefixUrl]);
        $this->signInAsManager($this->manager);

        $this->send($image, $body($this))->assertUnprocessable()
            ->assertOnlyJsonValidationErrors([$field])
            ->assertJsonPath("errors.{$field}.0", $message);

        $rank = Rank::query()->firstOrFail();
        $this->assertSame($gifUrl, $rank->gif_url);
        $this->assertSame($prefixUrl, $rank->prefix_url);
        $this->assertSame(0, ManagementAction::count());
        $this->assertDiskHolds([$gifUrl, $prefixUrl]);
    }

    /**
     * PHP parses no multipart PUT body, so an upload is POST only.
     */
    public function test_an_upload_by_put_is_method_not_allowed(): void
    {
        $this->archmage();
        $this->signInAsManager($this->manager);

        $this->put('/api/management/ranks/archmage/gif', ['gif' => $this->gifFile()], self::FROM_WEBSITE + ['Accept' => 'application/json'])
            ->assertMethodNotAllowed()
            ->assertJsonPath('code', 'method_not_allowed');
        $this->put('/api/management/ranks/archmage/prefix', ['prefix' => $this->pngFile()], self::FROM_WEBSITE + ['Accept' => 'application/json'])
            ->assertMethodNotAllowed()
            ->assertJsonPath('code', 'method_not_allowed');

        $this->assertNull(Rank::query()->value('gif_url'));
        $this->assertSame(0, ManagementAction::count());
        $this->assertDiskHolds([]);
    }

    /**
     * Another manager deleted the rank while its page was open (review focus
     * 3): on the action, as the route binding would already answer 404.
     */
    public function test_a_rank_deleted_meanwhile_leaves_no_new_file(): void
    {
        $rank = $this->archmage();
        $rank->delete();

        foreach (['gif_url' => $this->gifFile(), 'prefix_url' => $this->pngFile()] as $column => $file) {
            try {
                app(ChangeRankImage::class)->handle($this->manager, 'boss@example.com', $rank, $column, $file);
                $this->fail("RankNotFound was not thrown for {$column}.");
            } catch (RankNotFound) {
                // expected
            }
        }

        $this->assertDiskHolds([]);
        $this->assertSame(0, ManagementAction::count());
    }
}
