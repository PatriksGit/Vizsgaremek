<?php

namespace Tests\Feature\Http\Controllers;

use App\Models\Account;
use App\Support\RankImages;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Storage;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Support\MakesRankUploads;
use Tests\Support\SignsInToManagement;
use Tests\TestCase;

class RankImageControllerTest extends TestCase
{
    use LazilyRefreshDatabase;
    use MakesRankUploads;
    use SignsInToManagement;

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake(RankImages::DISK);
    }

    private function store(string $kind = 'gif'): string
    {
        $file = $kind === 'gif' ? $this->gifFile() : $this->pngFile();

        return RankImages::store($file, $kind);
    }

    public function test_a_website_request_gets_no_cookie(): void
    {
        $account = Account::factory()->withPassword('titkos-jelszo')->create();
        $this->logInOnWebsite($account);
        $url = $this->store();

        $response = $this->getJson($url, self::FROM_WEBSITE);

        $response->assertOk();
        $this->assertSame([], $response->headers->getCookies());
    }

    public function test_serves_a_gif_and_a_png_with_their_headers(): void
    {
        $gifUrl = $this->store('gif');
        $pngUrl = $this->store('png');

        $gif = $this->get($gifUrl);
        $png = $this->get($pngUrl);

        $gif->assertOk()->assertHeader('Content-Type', 'image/gif')->assertHeader('X-Content-Type-Options', 'nosniff');
        $png->assertOk()->assertHeader('Content-Type', 'image/png')->assertHeader('X-Content-Type-Options', 'nosniff');
        $this->assertSame(Storage::disk(RankImages::DISK)->get((string) RankImages::fileOf($gifUrl)), $gif->getContent());
        $this->assertSame(Storage::disk(RankImages::DISK)->get((string) RankImages::fileOf($pngUrl)), $png->getContent());

        foreach ([$gif, $png] as $response) {
            $cache = (string) $response->headers->get('Cache-Control');
            $this->assertStringContainsString('public', $cache);
            $this->assertStringContainsString('max-age=31536000', $cache);
            $this->assertStringContainsString('immutable', $cache);
        }
    }

    /**
     * @return array<string, array{0: string}>
     */
    public static function badNames(): array
    {
        $hex = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';

        return [
            'a short name' => ['a.gif'],
            'a php file' => ["{$hex}.php"],
            'upper-case hex' => [strtoupper($hex).'.gif'],
            '33 hex characters' => ["{$hex}a.gif"],
            'an encoded traversal' => ['..%2F.env'],
            'a path below the name' => ["{$hex}.gif/x"],
        ];
    }

    #[DataProvider('badNames')]
    public function test_any_other_name_is_not_found(string $name): void
    {
        $this->getJson('/api/rank-images/'.$name)->assertNotFound()->assertJsonPath('code', 'not_found');
    }

    public function test_a_well_formed_name_without_a_file_is_not_found(): void
    {
        $this->getJson('/api/rank-images/'.str_repeat('b', 32).'.png')
            ->assertNotFound()
            ->assertJsonPath('code', 'ranks.image_not_found')
            ->assertJsonPath('message', 'Nincs ilyen kép.');
    }

    public function test_limit(): void
    {
        $url = $this->store();

        for ($i = 0; $i < 240; $i++) {
            $this->get($url)->assertOk();
        }

        $this->getJson($url)->assertTooManyRequests()->assertJsonPath('code', 'too_many_requests');
    }
}
