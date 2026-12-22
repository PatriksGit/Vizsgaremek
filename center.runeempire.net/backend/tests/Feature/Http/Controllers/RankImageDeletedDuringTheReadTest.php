<?php

namespace Tests\Feature\Http\Controllers;

use App\Models\Rank;
use App\Support\RankImages;
use Illuminate\Filesystem\FilesystemAdapter;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Support\Facades\Storage;
use Tests\Support\MakesRankUploads;
use Tests\TestCase;

/** A visitor asks for a rank image while a manager replaces it: the file is deleted just before the controller reads it. */
class RankImageDeletedDuringTheReadTest extends TestCase
{
    use LazilyRefreshDatabase, MakesRankUploads;

    private function askWhile(bool $replaced): array
    {
        Exceptions::fake();
        Storage::fake(RankImages::DISK, ['throw' => true]);
        $url = RankImages::store($this->gifFile(), 'gif');
        $real = Storage::disk(RankImages::DISK);
        Storage::set(RankImages::DISK, new class($real, $replaced ? fn () => RankImages::forget($url) : fn () => null) extends FilesystemAdapter
        {
            public function __construct(FilesystemAdapter $real, private readonly \Closure $beforeRead)
            {
                parent::__construct($real->getDriver(), $real->getAdapter(), $real->getConfig());
            }

            public function get($path)
            {
                ($this->beforeRead)();

                return parent::get($path);
            }
        });
        $answer = $this->getJson($url);

        return [$answer->status(), $answer->status() === 200 ? null : $answer->json('code'), count(Exceptions::reported())];
    }

    public function test_an_image_deleted_meanwhile_is_not_found(): void
    {
        $this->assertSame([404, 'ranks.image_not_found', 0], $this->askWhile(true));
    }

    public function test_an_image_left_alone_is_answered(): void
    {
        $this->assertSame([200, null, 0], $this->askWhile(false));
        $this->assertSame(0, Rank::count());
    }
}
