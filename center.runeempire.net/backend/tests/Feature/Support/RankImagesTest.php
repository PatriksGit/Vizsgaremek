<?php

namespace Tests\Feature\Support;

use App\Models\Rank;
use App\Support\RankImages;
use Illuminate\Contracts\Filesystem\Filesystem;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Mockery;
use PHPUnit\Framework\Attributes\DataProvider;
use RuntimeException;
use Tests\Support\MakesRankUploads;
use Tests\TestCase;

class RankImagesTest extends TestCase
{
    use LazilyRefreshDatabase;
    use MakesRankUploads;

    private const string NAME = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake(RankImages::DISK);
    }

    public function test_the_fixture_images_are_what_they_claim(): void
    {
        $gif = $this->gifFile(640, 256);
        $png = $this->pngFile(12, 7);

        $this->assertSame([640, 256], array_slice((array) getimagesize($gif->getPathname()), 0, 2));
        $this->assertSame([12, 7], array_slice((array) getimagesize($png->getPathname()), 0, 2));
        $this->assertSame('image/gif', $gif->getMimeType());
        $this->assertSame('image/png', $png->getMimeType());
        $this->assertSame('image/gif', $this->gifFile(name: 'x.png')->getMimeType());
        $this->assertSame(filesize($this->gifFile(padBytes: 100)->getPathname()), filesize($this->gifFile()->getPathname()) + 100);
    }

    public function test_store_keeps_the_bytes_under_a_generated_name(): void
    {
        $file = $this->pngFile();

        $url = RankImages::store($file, 'png');

        $this->assertMatchesRegularExpression('#\A/api/rank-images/[a-f0-9]{32}\.png\z#', $url);
        $name = RankImages::fileOf($url);
        $this->assertNotNull($name);
        Storage::disk(RankImages::DISK)->assertExists($name);
        $this->assertSame(file_get_contents($file->getPathname()), Storage::disk(RankImages::DISK)->get($name));
        $this->assertNotSame($url, RankImages::store($file, 'png'));
    }

    public function test_a_write_that_fails_throws(): void
    {
        $disk = Mockery::mock(Filesystem::class);
        $disk->shouldReceive('putFileAs')->once()->andReturn(false);
        Storage::set(RankImages::DISK, $disk);

        $this->expectException(RuntimeException::class);

        RankImages::store($this->gifFile(), 'gif');
    }

    /**
     * @return array<string, array{0: ?string}>
     */
    public static function foreignUrls(): array
    {
        $hex = self::NAME;

        return [
            'null' => [null],
            'a seeded gif' => ['/ranks/caster.gif'],
            'a seeded icon' => ['/rank_icons/caster.png'],
            'another host' => ["https://x/api/rank-images/{$hex}.gif"],
            'traversal' => ["/api/rank-images/../{$hex}.gif"],
            'a query string' => ["/api/rank-images/{$hex}.gif?v=1"],
            'upper-case hex' => ['/api/rank-images/'.strtoupper($hex).'.gif'],
            'a php file' => ["/api/rank-images/{$hex}.php"],
            'a trailing newline' => ["/api/rank-images/{$hex}.gif\n"],
        ];
    }

    #[DataProvider('foreignUrls')]
    public function test_file_of_accepts_only_generated_urls(?string $url): void
    {
        $this->assertNull(RankImages::fileOf($url));
    }

    public function test_file_of_names_a_generated_file(): void
    {
        $this->assertSame(self::NAME.'.gif', RankImages::fileOf('/api/rank-images/'.self::NAME.'.gif'));
        $this->assertSame(self::NAME.'.png', RankImages::fileOf('/api/rank-images/'.self::NAME.'.png'));
    }

    public function test_forget_deletes_an_unreferenced_file(): void
    {
        $url = RankImages::store($this->gifFile(), 'gif');
        $name = (string) RankImages::fileOf($url);

        RankImages::forget($url);

        Storage::disk(RankImages::DISK)->assertMissing($name);
    }

    public function test_forget_keeps_a_file_a_rank_row_still_uses(): void
    {
        $gifUrl = RankImages::store($this->gifFile(), 'gif');
        $prefixUrl = RankImages::store($this->pngFile(), 'png');
        Rank::factory()->create(['gif_url' => $gifUrl]);
        Rank::factory()->create(['prefix_url' => $prefixUrl]);

        RankImages::forget($gifUrl);
        RankImages::forget($prefixUrl);

        Storage::disk(RankImages::DISK)->assertExists((string) RankImages::fileOf($gifUrl));
        Storage::disk(RankImages::DISK)->assertExists((string) RankImages::fileOf($prefixUrl));
    }

    public function test_forget_ignores_seeded_paths_and_null(): void
    {
        $url = RankImages::store($this->gifFile(), 'gif');

        RankImages::forget(null);
        RankImages::forget('/ranks/caster.gif');

        Storage::disk(RankImages::DISK)->assertExists((string) RankImages::fileOf($url));
    }

    public function test_forget_never_throws(): void
    {
        $disk = Mockery::mock(Filesystem::class);
        $disk->shouldReceive('delete')->once()->andThrow(new RuntimeException('disk gone'));
        Storage::set(RankImages::DISK, $disk);

        RankImages::forget('/api/rank-images/'.self::NAME.'.gif');

        $this->assertTrue(true);
    }
}
