<?php

namespace Tests\Support;

use App\Support\GameRedis;
use RuntimeException;

/**
 * GameRedis for the tests (TestCase binds one for every test): it keeps the
 * messages instead of publishing them, or fails like a dead Redis when $down.
 */
class FakeGameRedis extends GameRedis
{
    /** @var list<array{0: string, 1: string}> [channel, message] in the order sent */
    public array $published = [];

    public bool $down = false;

    protected function send(string $channel, string $message): void
    {
        if ($this->down) {
            throw new RuntimeException('Redis is down.');
        }

        $this->published[] = [$channel, $message];
    }
}
