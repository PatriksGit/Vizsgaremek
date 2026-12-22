<?php

namespace Tests\Support;

use Illuminate\Foundation\Application;
use PHPUnit\Framework\Assert;
use Tests\TestCase;

/**
 * Boots the application with the cache in the database, as in production, instead of phpunit.xml's array store:
 * the limiters and locks then run their real queries. It has to be set before the boot, which resolves the limiter.
 *
 * @mixin TestCase
 */
trait UsesDatabaseCache
{
    public function createApplication(): Application
    {
        $saved = $_SERVER['CACHE_STORE'] ?? null;
        $_SERVER['CACHE_STORE'] = 'database';

        try {
            $app = parent::createApplication();
            Assert::assertSame('database', $app['config']['cache.default']);

            return $app;
        } finally {
            if ($saved === null) {
                unset($_SERVER['CACHE_STORE']);
            } else {
                $_SERVER['CACHE_STORE'] = $saved;
            }
        }
    }
}
