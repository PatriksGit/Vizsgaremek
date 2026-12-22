<?php

namespace Tests\Feature\Http\Controllers;

use App\Support\RankImages;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\Support\MakesRankUploads;
use Tests\TestCase;

/** A rank image that is there but cannot be read (a file owned by another user) is an error, never an empty image a browser keeps for a year. */
class UnreadableRankImageTest extends TestCase
{
    use LazilyRefreshDatabase, MakesRankUploads;

    private function ask(int $mode): array
    {
        Storage::fake(RankImages::DISK);
        $url = RankImages::store($this->gifFile(), 'gif');
        chmod(Storage::disk(RankImages::DISK)->path((string) RankImages::fileOf($url)), $mode);
        $answer = $this->get($url, ['Accept' => 'application/json']);

        return [$answer->status(), str_contains((string) $answer->headers->get('Cache-Control'), 'immutable')];
    }

    public function test_an_unreadable_file_is_an_error_nobody_caches(): void
    {
        $this->assertSame([500, false], $this->ask(0));
    }

    public function test_a_readable_file_is_cached_for_good(): void
    {
        $this->assertSame([200, true], $this->ask(0644));
    }
}
