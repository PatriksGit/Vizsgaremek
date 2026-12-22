<?php

namespace Tests\Feature\Config;

use Tests\TestCase;

/**
 * The `game` Redis connection: the one the game's RunePoints plugin listens
 * on. It must reach the same server as the website's own Redis unless told
 * otherwise, and it must carry no key prefix.
 */
class GameRedisConfigTest extends TestCase
{
    private const KEYS = ['REDIS_GAME_HOST', 'REDIS_GAME_PORT', 'REDIS_GAME_USERNAME', 'REDIS_GAME_PASSWORD'];

    public function test_the_game_connection_has_no_prefix(): void
    {
        $this->assertSame('', config('database.redis.game.options.prefix'));
        $this->assertNotSame('', config('database.redis.options.prefix'));
    }

    /**
     * Pub/sub ignores the database number, and phpredis sends SELECT only when
     * the key is set: a PUBLISH-only ACL user on the game's Redis would fail it.
     */
    public function test_the_game_connection_selects_no_database(): void
    {
        $this->assertArrayNotHasKey('database', config('database.redis.game'));
    }

    public function test_it_uses_the_websites_redis_unless_told_otherwise(): void
    {
        $missing = $this->configWith('database.php', array_fill_keys(self::KEYS, null))['redis'];
        $empty = $this->configWith('database.php', array_fill_keys(self::KEYS, ''))['redis'];

        foreach ([$missing, $empty] as $redis) {
            foreach (['host', 'port', 'username', 'password'] as $key) {
                $this->assertSame($redis['default'][$key], $redis['game'][$key], "game {$key} follows the default connection");
            }
        }
    }

    public function test_a_set_game_port_is_used(): void
    {
        $redis = $this->configWith('database.php', ['REDIS_GAME_PORT' => '6390'])['redis'];

        $this->assertEquals(6390, $redis['game']['port']);
        $this->assertNotEquals(6390, $redis['default']['port']);
    }
}
