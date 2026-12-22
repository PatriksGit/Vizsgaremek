<?php

namespace Tests\Feature\Config;

use ArrayObject;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

/** config/cache.php serializable_classes: whoever can write a cache row must not get a PHP object built from it. */
class CacheGivesBackNoObjectTest extends TestCase
{
    use LazilyRefreshDatabase;

    public function test_the_cache_gives_back_no_object(): void
    {
        config(['cache.default' => 'database']);
        Cache::put('object', new ArrayObject(['x']), 60);

        $this->assertNotInstanceOf(ArrayObject::class, Cache::get('object'));
    }
}
