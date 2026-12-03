<?php

namespace Tests\Feature\Support;

use App\Support\GameRedis;
use Illuminate\Support\Facades\Exceptions;
use RuntimeException;
use Tests\Support\FakeGameRedis;
use Tests\TestCase;

class GameRedisTest extends TestCase
{
    private function fake(): FakeGameRedis
    {
        $fake = app(GameRedis::class);
        $this->assertInstanceOf(FakeGameRedis::class, $fake, 'every test gets the fake, so none reaches a real Redis');

        return $fake;
    }

    public function test_runes_changed_publishes_the_bare_uuid(): void
    {
        app(GameRedis::class)->runesChanged('8667ba71-b85a-4004-af54-457a9734eed7');

        $this->assertSame([['runepoints:changed', '8667ba71-b85a-4004-af54-457a9734eed7']], $this->fake()->published);
    }

    public function test_a_failed_publish_is_reported_and_swallowed(): void
    {
        Exceptions::fake();
        $fake = $this->fake();
        $fake->down = true;

        $fake->runesChanged('8667ba71-b85a-4004-af54-457a9734eed7');

        Exceptions::assertReported(RuntimeException::class);
        $this->assertSame([], $fake->published);
    }
}
