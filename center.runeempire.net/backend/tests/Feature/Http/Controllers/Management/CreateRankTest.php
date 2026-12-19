<?php

namespace Tests\Feature\Http\Controllers\Management;

use App\Actions\CreateRank;
use App\Exceptions\Ranks\LuckPermsUnavailable;
use App\Models\Account;
use App\Models\ManagementAction;
use App\Models\Rank;
use App\Models\RankPrice;
use App\Support\RankImages;
use Closure;
use Illuminate\Contracts\Filesystem\Filesystem;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use Mockery;
use PHPUnit\Framework\Attributes\DataProvider;
use RuntimeException;
use Tests\Support\MakesRankUploads;
use Tests\Support\SignsInToManagement;
use Tests\TestCase;

/**
 * POST /api/management/ranks (Rangok tool, 2026-11-30): staff create a rank
 * with its banner GIF and optional prefix image, for a LuckPerms group that
 * may be sold; logged, and nothing stays behind when it fails.
 */
class CreateRankTest extends TestCase
{
    use LazilyRefreshDatabase, MakesRankUploads, SignsInToManagement;

    private Account $manager;

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake(RankImages::DISK);
        $this->manager = Account::factory()->withPassword('titkos-jelszo')->create(['display_name' => 'Boss']);
    }

    /**
     * @param  array<string, mixed>  $body
     */
    private function send(array $body): TestResponse
    {
        return $this->post('/api/management/ranks', $body, self::FROM_WEBSITE + ['Accept' => 'application/json']);
    }

    /**
     * A valid multipart body (the text fields and a GIF), changed by $overrides, without $except.
     *
     * @param  array<string, mixed>  $overrides
     * @param  list<string>  $except
     * @return array<string, mixed>
     */
    private function body(array $overrides = [], array $except = []): array
    {
        return array_diff_key($this->rankFields($overrides + ['gif' => $this->gifFile()]), array_flip($except));
    }

    private function assertDiskEmpty(): void
    {
        $this->assertSame([], Storage::disk(RankImages::DISK)->allFiles());
    }

    public function test_guard_applies(): void
    {
        $this->send($this->body())->assertUnauthorized();

        $this->grantManagementPermission($this->manager);
        $this->logInOnWebsite($this->manager);

        $this->send($this->body())->assertForbidden()->assertJsonPath('code', 'management.sign_in_required');
        $this->assertSame(0, Rank::count());
        $this->assertDiskEmpty();
    }

    public function test_creates_the_rank_with_its_images_and_logs(): void
    {
        $this->luckPermsGroup('caster');
        Rank::factory()->create(['group' => 'dragon', 'sort_order' => 4]);
        $this->signInAsManager($this->manager);
        $gif = $this->gifFile();
        $prefix = $this->pngFile();

        $response = $this->send($this->body(['group' => 'Caster', 'season_ends_on' => '2026-12-26', 'gif' => $gif, 'prefix' => $prefix]))
            ->assertCreated()
            ->assertJsonPath('data.group', 'caster')
            ->assertJsonPath('data.name', 'Caster')
            ->assertJsonPath('data.details', "## Globális\n- Repülés")
            ->assertJsonPath('data.prices', [['days' => 30, 'runes' => 1000], ['days' => 90, 'runes' => 2600]])
            ->assertJsonPath('data.season_ends_at', '2026-12-26T23:00:00Z')
            ->assertJsonPath('data.season_ends_on', '2026-12-26')
            ->assertJsonPath('data.weight', 10);

        $pattern = '#\A/api/rank-images/'.RankImages::FILE_PATTERN.'\z#';
        $gifUrl = (string) $response->json('data.gif_url');
        $prefixUrl = (string) $response->json('data.prefix_url');
        $this->assertMatchesRegularExpression($pattern, $gifUrl);
        $this->assertMatchesRegularExpression($pattern, $prefixUrl);
        $this->assertStringEndsWith('.gif', $gifUrl);
        $this->assertStringEndsWith('.png', $prefixUrl);
        $disk = Storage::disk(RankImages::DISK);
        $this->assertSame(file_get_contents($gif->getPathname()), $disk->get((string) RankImages::fileOf($gifUrl)));
        $this->assertSame(file_get_contents($prefix->getPathname()), $disk->get((string) RankImages::fileOf($prefixUrl)));

        $rank = Rank::query()->where('group', 'caster')->firstOrFail();
        $this->assertSame(5, $rank->sort_order);
        $this->assertSame($gifUrl, $rank->gif_url);
        $this->assertSame($prefixUrl, $rank->prefix_url);

        $this->assertDatabaseCount('management_actions', 1);
        $this->assertDatabaseHas('management_actions', [
            'action' => 'rank_created', 'manager_account_id' => $this->manager->id, 'manager_name' => 'Boss', 'manager_email' => 'boss@example.com',
            'target_account_id' => null, 'target_name' => 'caster', 'old_value' => null, 'new_value' => 'Caster',
        ]);
    }

    /**
     * Each rank sells for its own 1..4 durations (2026-12-04): they are kept
     * in rank_prices and answered shortest first, whatever order they came in.
     */
    public function test_a_rank_is_created_with_its_own_durations(): void
    {
        $this->luckPermsGroup('caster');
        $this->signInAsManager($this->manager);

        $this->send($this->body(['prices' => [['days' => 90, 'runes' => 2600], ['days' => 7, 'runes' => 300], ['days' => 30, 'runes' => 1000]]]))
            ->assertCreated()
            ->assertJsonPath('data.prices', [['days' => 7, 'runes' => 300], ['days' => 30, 'runes' => 1000], ['days' => 90, 'runes' => 2600]]);

        $rank = Rank::query()->where('group', 'caster')->sole();
        $this->assertDatabaseCount('rank_prices', 3);
        $this->assertSame(
            [7 => 300, 30 => 1000, 90 => 2600],
            RankPrice::query()->where('rank_id', $rank->id)->orderBy('days')->pluck('runes', 'days')->all(),
        );
    }

    /** The smallest list: one duration is a whole offer (min:1). */
    public function test_a_rank_is_created_with_a_single_duration(): void
    {
        $this->luckPermsGroup('caster');
        $this->signInAsManager($this->manager);

        $this->send($this->body(['prices' => [['days' => 7, 'runes' => 100]]]))
            ->assertCreated()
            ->assertJsonPath('data.prices', [['days' => 7, 'runes' => 100]]);

        $rank = Rank::query()->where('group', 'caster')->sole();
        $this->assertDatabaseCount('rank_prices', 1);
        $this->assertSame([7 => 100], RankPrice::query()->where('rank_id', $rank->id)->pluck('runes', 'days')->all());
    }

    /** The form is multipart, which cannot carry null: an empty `days` is a permanent rank. */
    public function test_a_permanent_rank_is_created(): void
    {
        $this->luckPermsGroup('caster');
        $this->signInAsManager($this->manager);

        $this->send($this->body(['prices' => [['days' => '', 'runes' => '5000']]]))
            ->assertCreated()
            ->assertJsonPath('data.prices', [['days' => null, 'runes' => 5000]]);

        $price = RankPrice::query()->sole();
        $this->assertNull($price->days);
        $this->assertSame(5000, $price->runes);
    }

    /**
     * Each row: the body (built in the test, like invalidBodies), the keys
     * that must fail (nothing else may) and the message on each.
     *
     * @return array<string, array{Closure(self): array<string, mixed>, list<string>, string}>
     */
    public static function refusedPrices(): array
    {
        $prices = fn (array $prices): Closure => fn (self $t): array => $t->body(['prices' => $prices]);

        return [
            'no durations' => [$prices([]), ['prices'], 'Legalább egy időtartam kell.'],
            'five durations' => [$prices(array_map(fn (int $days): array => ['days' => $days, 'runes' => 100], [1, 2, 3, 4, 5])), ['prices'], 'Legfeljebb 4 időtartam adható meg.'],
            'the same days twice' => [$prices([['days' => 30, 'runes' => 1], ['days' => 30, 'runes' => 2]]), ['prices.0.days', 'prices.1.days'], 'Ez az időtartam már szerepel.'],
            'days of 0' => [$prices([['days' => 0, 'runes' => 100]]), ['prices.0.days'], 'Nap legalább 1 legyen.'],
            'days of 366' => [$prices([['days' => 366, 'runes' => 100]]), ['prices.0.days'], 'Nap legfeljebb 365 lehet.'],
            'permanent beside a duration' => [$prices([['days' => 30, 'runes' => 100], ['days' => '', 'runes' => 200]]), ['prices.1.days'], 'Nap megadása kötelező.'],
            'permanent twice' => [$prices([['days' => '', 'runes' => 100], ['days' => '', 'runes' => 200]]), ['prices.0.days', 'prices.1.days'], 'Nap megadása kötelező.'],
            'no days key' => [$prices([['runes' => 100]]), ['prices.0.days'], 'Nap megadása kötelező.'],
            'runes of 0' => [$prices([['days' => 30, 'runes' => 0]]), ['prices.0.runes'], 'Ár legalább 1 legyen.'],
            'runes of 1.5' => [$prices([['days' => 30, 'runes' => '1.5']]), ['prices.0.runes'], 'Ár egész szám legyen.'],
            'runes over a million' => [$prices([['days' => 30, 'runes' => 1000001]]), ['prices.0.runes'], 'Ár legfeljebb 1000000 lehet.'],
            'the old body with price_30 alone' => [fn (self $t): array => $t->body(['price_30' => 1000], except: ['prices']), ['prices'], 'Legalább egy időtartam kell.'],
        ];
    }

    /**
     * The keys are read flat: a key like prices.0.days holds dots, so a JSON
     * path would look for nested arrays.
     *
     * @param  Closure(self): array<string, mixed>  $body
     * @param  list<string>  $fields
     */
    #[DataProvider('refusedPrices')]
    public function test_refused_prices(Closure $body, array $fields, string $message): void
    {
        $this->luckPermsGroup('caster');
        $this->signInAsManager($this->manager);

        $response = $this->send($body($this))->assertUnprocessable()->assertOnlyJsonValidationErrors($fields);

        foreach ($fields as $field) {
            $this->assertSame($message, $response->json('errors')[$field][0]);
        }
        $this->assertSame(0, Rank::count());
        $this->assertDatabaseCount('rank_prices', 0);
        $this->assertSame(0, ManagementAction::count());
        $this->assertDiskEmpty();
    }

    public function test_a_colour_is_stored_upper_case(): void
    {
        $this->luckPermsGroup('caster');
        $this->signInAsManager($this->manager);

        $this->send($this->body(['color' => '#9b1fd6']))->assertCreated()
            ->assertJsonPath('data.own_color', '#9B1FD6')
            ->assertJsonPath('data.color', '#9B1FD6');

        $this->assertSame('#9B1FD6', Rank::query()->value('color'));
    }

    public function test_no_colour_stores_null(): void
    {
        $this->luckPermsGroup('caster');
        $this->signInAsManager($this->manager);

        $this->send($this->body())->assertCreated()->assertJsonPath('data.own_color', null);

        $this->assertNull(Rank::query()->value('color'));
    }

    public function test_a_rank_without_a_prefix_or_season(): void
    {
        $this->luckPermsGroup('caster');
        $this->signInAsManager($this->manager);

        // An empty date field arrives as '' in a multipart body: it means year-round.
        $this->send($this->body(['season_ends_on' => '']))->assertCreated()
            ->assertJsonPath('data.prefix_url', null)
            ->assertJsonPath('data.season_ends_at', null)
            ->assertJsonPath('data.season_ends_on', null);

        $this->assertSame(1, Rank::query()->where('group', 'caster')->value('sort_order'));
        $this->assertCount(1, Storage::disk(RankImages::DISK)->allFiles());
    }

    public function test_a_rank_can_be_created_without_a_gif(): void
    {
        $this->luckPermsGroup('caster');
        $this->signInAsManager($this->manager);

        $this->send($this->body(except: ['gif']))->assertCreated()
            ->assertJsonPath('data.group', 'caster')
            ->assertJsonPath('data.gif_url', null);

        $this->assertNull(Rank::query()->where('group', 'caster')->value('gif_url'));
        $this->assertDiskEmpty();
        $this->assertDatabaseCount('management_actions', 1);
    }

    public function test_a_summer_season_end_follows_daylight_saving(): void
    {
        $this->luckPermsGroup('caster');
        $this->signInAsManager($this->manager);

        $this->send($this->body(['season_ends_on' => '2027-07-01']))->assertCreated()
            ->assertJsonPath('data.season_ends_at', '2027-07-01T22:00:00Z')
            ->assertJsonPath('data.season_ends_on', '2027-07-01');
    }

    /**
     * Each row: the field that must fail, the body (built in the test: a
     * data provider cannot make files), and the expected message.
     *
     * @return array<string, array{string, Closure(self): array<string, mixed>, string}>
     */
    public static function invalidBodies(): array
    {
        return [
            'name missing' => ['name', fn (self $t): array => $t->body(except: ['name']), 'Név megadása kötelező.'],
            'name of 65 characters' => ['name', fn (self $t): array => $t->body(['name' => str_repeat('a', 65)]), 'Név legfeljebb 64 karakter lehet.'],
            'details missing' => ['details', fn (self $t): array => $t->body(except: ['details']), 'Leírás megadása kötelező.'],
            'details of 15,001 characters' => ['details', fn (self $t): array => $t->body(['details' => str_repeat('a', 15001)]), 'Leírás legfeljebb 15000 karakter lehet.'],
            'season month 13' => ['season_ends_on', fn (self $t): array => $t->body(['season_ends_on' => '2026-13-01']), 'Szezon vége formátuma érvénytelen.'],
            'season on 30 February' => ['season_ends_on', fn (self $t): array => $t->body(['season_ends_on' => '2027-02-30']), 'Szezon vége formátuma érvénytelen.'],
            'season in another format' => ['season_ends_on', fn (self $t): array => $t->body(['season_ends_on' => '26/12/2026']), 'Szezon vége formátuma érvénytelen.'],
            'season in 2038' => ['season_ends_on', fn (self $t): array => $t->body(['season_ends_on' => '2038-01-01']), 'A szezon vége legkésőbb 2037.12.31. lehet.'],
            'season with a five-digit year' => ['season_ends_on', fn (self $t): array => $t->body(['season_ends_on' => '20266-01-01']), 'Szezon vége formátuma érvénytelen.'],
            'season in the year 202' => ['season_ends_on', fn (self $t): array => $t->body(['season_ends_on' => '0202-12-26']), 'A szezon vége legkorábban 2000.01.01. lehet.'],
            'season before 1970' => ['season_ends_on', fn (self $t): array => $t->body(['season_ends_on' => '1969-12-31']), 'A szezon vége legkorábban 2000.01.01. lehet.'],
            'colour without the hash' => ['color', fn (self $t): array => $t->body(['color' => '9B1FD6']), 'A szín #RRGGBB formátumú legyen.'],
            'colour of five digits' => ['color', fn (self $t): array => $t->body(['color' => '#9B1FD']), 'A szín #RRGGBB formátumú legyen.'],
            'colour with a non-hex digit' => ['color', fn (self $t): array => $t->body(['color' => '#GGGGGG']), 'A szín #RRGGBB formátumú legyen.'],
            'colour as a name' => ['color', fn (self $t): array => $t->body(['color' => 'red']), 'A szín #RRGGBB formátumú legyen.'],
            'group with a space' => ['group', fn (self $t): array => $t->body(['group' => 'has space']), 'A csoport neve csak kisbetűt, számot és _ + . - jelet tartalmazhat, legfeljebb 64 karaktert.'],
            'group of 65 characters' => ['group', fn (self $t): array => $t->body(['group' => str_repeat('a', 65)]), 'A csoport neve csak kisbetűt, számot és _ + . - jelet tartalmazhat, legfeljebb 64 karaktert.'],
            'group with an accent' => ['group', fn (self $t): array => $t->body(['group' => 'é']), 'A csoport neve csak kisbetűt, számot és _ + . - jelet tartalmazhat, legfeljebb 64 karaktert.'],
            'group of only dots' => ['group', fn (self $t): array => $t->body(['group' => '..']), 'A csoport neve nem állhat csak pontokból.'],
            'gif with PNG bytes' => ['gif', fn (self $t): array => $t->body(['gif' => $t->pngFile(name: 'x.gif')]), 'A banner csak GIF fájl lehet.'],
            'gif 63 px wide' => ['gif', fn (self $t): array => $t->body(['gif' => $t->gifFile(63, 256)]), 'A GIF oldalai 64 és 2048 képpont közöttiek lehetnek.'],
            'gif 2049 px high' => ['gif', fn (self $t): array => $t->body(['gif' => $t->gifFile(640, 2049)]), 'A GIF oldalai 64 és 2048 képpont közöttiek lehetnek.'],
            'gif over 5 MB' => ['gif', fn (self $t): array => $t->body(['gif' => $t->gifFile(padBytes: 5 * 1024 * 1024 + 1024)]), 'A GIF legfeljebb 5 MB lehet.'],
            'prefix with GIF bytes' => ['prefix', fn (self $t): array => $t->body(['prefix' => $t->gifFile(12, 7, name: 'x.png')]), 'A prefix kép csak PNG fájl lehet.'],
            'prefix 257 px wide' => ['prefix', fn (self $t): array => $t->body(['prefix' => $t->pngFile(257, 7)]), 'A prefix kép oldalai 1 és 256 képpont közöttiek lehetnek.'],
            'prefix over 64 KiB' => ['prefix', fn (self $t): array => $t->body(['prefix' => $t->pngFile(padBytes: 64 * 1024 + 1024)]), 'A prefix kép legfeljebb 64 KB lehet.'],
        ];
    }

    /**
     * @param  Closure(self): array<string, mixed>  $body
     */
    #[DataProvider('invalidBodies')]
    public function test_validation(string $field, Closure $body, string $message): void
    {
        $this->luckPermsGroup('caster');
        $this->signInAsManager($this->manager);

        $this->send($body($this))->assertUnprocessable()
            ->assertOnlyJsonValidationErrors([$field])
            ->assertJsonPath("errors.{$field}.0", $message);

        $this->assertSame(0, Rank::count());
        $this->assertSame(0, ManagementAction::count());
        $this->assertDiskEmpty();
    }

    public function test_details_of_15000_emoji_are_stored_whole(): void
    {
        $this->luckPermsGroup('caster');
        $this->signInAsManager($this->manager);
        $details = str_repeat('😀', 15000);

        $this->send($this->body(['details' => $details]))->assertCreated();

        $this->assertSame($details, Rank::query()->where('group', 'caster')->value('details'));
    }

    public function test_line_breaks_are_stored_as_lf(): void
    {
        $this->luckPermsGroup('caster');
        $this->signInAsManager($this->manager);

        $this->send($this->body(['details' => "a\r\nb\rc"]))->assertCreated()->assertJsonPath('data.details', "a\nb\nc");

        $this->assertSame("a\nb\nc", Rank::query()->where('group', 'caster')->value('details'));
    }

    public function test_a_file_over_the_php_upload_limit_is_a_422_on_its_field(): void
    {
        $this->luckPermsGroup('caster');
        $this->signInAsManager($this->manager);
        $path = $this->gifFile()->getPathname();

        $this->send($this->body(['gif' => new UploadedFile($path, 'banner.gif', 'image/gif', UPLOAD_ERR_INI_SIZE, true)]))
            ->assertUnprocessable()
            ->assertOnlyJsonValidationErrors(['gif'])
            ->assertJsonPath('errors.gif.0', 'GIF feltöltése nem sikerült, valószínűleg túl nagy a fájl.');

        $this->assertSame(0, Rank::count());
        $this->assertDiskEmpty();
    }

    /**
     * @return array<string, array{Closure(self): void, string, string}>
     */
    public static function refusedGroups(): array
    {
        return [
            'not in LuckPerms' => [fn (self $t) => null, 'ghost', 'Nincs ilyen csoport a LuckPermsben.'],
            'a staff group' => [fn (self $t) => $t->luckPermsGroup('helper', ['weight.10', '*']), 'helper', 'Ez a csoport staff-jogot ad, nem adható el.'],
            'already sold by a rank' => [function (self $t): void {
                $t->luckPermsGroup('caster');
                Rank::factory()->create(['group' => 'caster']);
            }, 'caster', 'Ezt a csoportot már árulja egy rang.'],
        ];
    }

    /**
     * @param  Closure(self): void  $arrange
     */
    #[DataProvider('refusedGroups')]
    public function test_group_refusals(Closure $arrange, string $group, string $message): void
    {
        $arrange($this);
        $ranks = Rank::count();
        $this->signInAsManager($this->manager);

        $this->send($this->body(['group' => $group, 'prefix' => $this->pngFile()]))
            ->assertUnprocessable()
            ->assertOnlyJsonValidationErrors(['group'])
            ->assertJsonPath('errors.group.0', $message);

        $this->assertSame($ranks, Rank::count());
        $this->assertSame(0, ManagementAction::count());
        $this->assertDiskEmpty();
    }

    /**
     * On the action: over HTTP the management guard needs LuckPerms itself
     * and answers 403 first.
     */
    public function test_unreadable_luckperms_stores_nothing(): void
    {
        Exceptions::fake();
        config(['database.plugins.luckperms' => 'center_missing_test']);

        try {
            app(CreateRank::class)->handle($this->manager, 'boss@example.com', $this->rankFields(), $this->gifFile(), $this->pngFile());
            $this->fail('LuckPermsUnavailable was not thrown.');
        } catch (LuckPermsUnavailable) {
            // expected
        }

        $this->assertSame(0, Rank::count());
        $this->assertSame(0, ManagementAction::count());
        $this->assertDiskEmpty();
    }

    /**
     * Another request sells the group between the validation and the insert.
     * The competing row is inserted through the query builder: an Eloquent
     * insert there would fire this listener again.
     */
    public function test_a_group_taken_at_the_same_moment_is_the_same_422_and_leaves_no_file(): void
    {
        $this->luckPermsGroup('caster');
        $this->signInAsManager($this->manager);
        Rank::creating(function (Rank $rank): void {
            DB::table('ranks')->insert(['group' => $rank->group, 'name' => 'Other', 'details' => 'x']);
        });

        $this->send($this->body(['prefix' => $this->pngFile()]))
            ->assertUnprocessable()
            ->assertOnlyJsonValidationErrors(['group'])
            ->assertJsonPath('errors.group.0', 'Ezt a csoportot már árulja egy rang.');

        $this->assertSame(0, ManagementAction::count());
        $this->assertDiskEmpty();
    }

    public function test_a_failed_log_row_takes_the_rank_and_its_files_back(): void
    {
        Exceptions::fake();
        $this->luckPermsGroup('caster');
        $this->signInAsManager($this->manager);
        ManagementAction::creating(fn () => throw new RuntimeException('log down'));

        $this->send($this->body(['prefix' => $this->pngFile()]))->assertServerError();

        $this->assertSame(0, Rank::count());
        $this->assertDiskEmpty();
    }

    public function test_a_failed_disk_write_creates_nothing(): void
    {
        Exceptions::fake();
        $this->luckPermsGroup('caster');
        $this->signInAsManager($this->manager);
        $disk = Mockery::mock(Filesystem::class);
        $disk->shouldReceive('putFileAs')->once()->andReturn(false);
        Storage::set(RankImages::DISK, $disk);

        $this->send($this->body())->assertServerError();

        $this->assertSame(0, Rank::count());
        $this->assertSame(0, ManagementAction::count());
    }

    public function test_a_failed_prefix_write_forgets_the_gif_just_stored(): void
    {
        Exceptions::fake();
        $this->luckPermsGroup('caster');
        $this->signInAsManager($this->manager);
        $disk = Mockery::mock(Filesystem::class);
        $disk->shouldReceive('putFileAs')->twice()->andReturnUsing(fn (string $path, UploadedFile $file, string $name): string|false => str_ends_with($name, '.gif') ? $name : false);
        $disk->shouldReceive('delete')->once()->with(Mockery::pattern('/\A[a-f0-9]{32}\.gif\z/'));
        Storage::set(RankImages::DISK, $disk);

        $this->send($this->body(['prefix' => $this->pngFile()]))->assertServerError();

        $this->assertSame(0, Rank::count());
        $this->assertSame(0, ManagementAction::count());
    }
}
