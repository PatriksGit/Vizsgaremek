<?php

namespace Tests\Feature\Config;

use Illuminate\Support\Facades\Route;
use Laravel\Sanctum\Http\Middleware\EnsureFrontendRequestsAreStateful;
use PDO;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * What the config files give when .env lacks a key (a teammate's or a
 * fresh server's file) or holds a typo. phpunit.xml pins these variables, so
 * each file is read with the variables removed or replaced.
 */
class ConfigDefaultsTest extends TestCase
{
    /**
     * Load a config file with environment variables replaced (null removes one).
     *
     * @param  array<string, string|null>  $variables
     * @return array<string, mixed>
     */
    private function configWith(string $file, array $variables): array
    {
        $saved = [];

        foreach ($variables as $variable => $value) {
            $saved[$variable] = [$_SERVER[$variable] ?? null, $_ENV[$variable] ?? null, getenv($variable)];
            unset($_SERVER[$variable], $_ENV[$variable]);
            putenv($variable);

            if ($value !== null) {
                $_SERVER[$variable] = $value;
            }
        }

        try {
            return require config_path($file);
        } finally {
            foreach ($saved as $variable => [$server, $env, $put]) {
                unset($_SERVER[$variable]);

                if ($server !== null) {
                    $_SERVER[$variable] = $server;
                }
                if ($env !== null) {
                    $_ENV[$variable] = $env;
                }
                if ($put !== false) {
                    putenv("{$variable}={$put}");
                }
            }
        }
    }

    public function test_cloudflare_tunnel_is_trusted_by_default(): void
    {
        $config = $this->configWith('trustedproxy.php', ['TRUSTED_PROXIES' => null]);

        $this->assertSame('127.0.0.1', $config['proxies']);
    }

    /**
     * The privacy notice lists the cookie by this name (owner, 2026-11-30);
     * Laravel's own default from APP_NAME was rune_empire_center_session.
     */
    public function test_the_session_cookie_is_called_runecenter_unless_set(): void
    {
        $this->assertSame('runecenter', $this->configWith('session.php', ['SESSION_COOKIE' => null])['cookie']);
        $this->assertSame('runecenter', $this->configWith('session.php', ['SESSION_COOKIE' => ''])['cookie']);
        $this->assertSame('mas_nev', $this->configWith('session.php', ['SESSION_COOKIE' => 'mas_nev'])['cookie']);
    }

    /** Without the lock a request still running at the logout saved the session back: the old cookie stayed logged in. */
    public function test_one_request_of_a_session_runs_at_a_time(): void
    {
        $this->assertTrue($this->configWith('session.php', [])['block']);

        foreach (['discord-widget', 'players.skin'] as $name) {
            $route = Route::getRoutes()->getByName($name);
            $this->assertNotContains(EnsureFrontendRequestsAreStateful::class, Route::gatherRouteMiddleware($route), "{$name} may be slow and needs no session, so it must not hold one.");
        }
    }

    public function test_an_empty_secure_cookie_line_is_automatic_not_off(): void
    {
        $this->assertNull($this->configWith('session.php', ['SESSION_SECURE_COOKIE' => ''])['secure']);
        $this->assertNull($this->configWith('session.php', ['SESSION_SECURE_COOKIE' => null])['secure']);
        $this->assertTrue($this->configWith('session.php', ['SESSION_SECURE_COOKIE' => 'true'])['secure']);
    }

    /** @return array<string, array{string|null, bool}> */
    public static function debugLines(): array
    {
        return [
            'missing' => [null, false], 'empty' => ['', false], 'false' => ['false', false], 'no' => ['no', false],
            'off' => ['off', false], 'a typo' => ['flase', false], 'a comma after it' => ['false,', false],
            'true' => ['true', true], '1' => ['1', true],
        ];
    }

    #[DataProvider('debugLines')]
    public function test_only_a_clear_yes_turns_debug_on(?string $line, bool $debug): void
    {
        $this->assertSame($debug, $this->configWith('app.php', ['APP_DEBUG' => $line])['debug']);
    }

    public function test_google_gets_a_few_seconds_to_answer(): void
    {
        $this->assertSame(['connect_timeout' => 5, 'timeout' => 5], $this->configWith('services.php', [])['google']['guzzle']);
    }

    /** Both MySQL servers: a refused connection fails in seconds, and a failed query is reported without its values. */
    public function test_both_databases_fail_fast_and_keep_query_values_out_of_the_log(): void
    {
        $connections = $this->configWith('database.php', [])['connections'];

        foreach (['mysql', 'global'] as $name) {
            $this->assertSame(5, $connections[$name]['options'][PDO::ATTR_TIMEOUT] ?? null, $name);
            $this->assertTrue($connections[$name]['mask_bindings_in_exception_messages'] ?? false, $name);
        }
    }

    public function test_sessions_get_their_own_redis_index_by_default(): void
    {
        $config = $this->configWith('database.php', ['REDIS_DB' => null]);

        $this->assertSame('3', (string) $config['redis']['default']['database'], 'Index 0 and 1 are the likeliest to be used by Pterodactyl on the shared Redis.');
    }

    /** phpredis reads an empty or mistyped index, or one Redis does not have (0-15), as 0, without a word: Pterodactyl's. */
    public function test_a_broken_redis_index_is_the_default_one(): void
    {
        foreach (['' => '3', 'e3' => '3', 'true' => '3', '33' => '3', '-1' => '3', '16' => '3', '0' => '0', '5' => '5', '15' => '15'] as $line => $index) {
            $this->assertSame($index, $this->configWith('database.php', ['REDIS_DB' => (string) $line])['redis']['default']['database'], "line '{$line}'");
        }
    }

    /** In the cache store (the Center database) the lock would take /api/auth/me down with Center. */
    public function test_the_session_lock_is_kept_in_redis_next_to_the_sessions(): void
    {
        $this->assertSame('redis', $this->configWith('session.php', ['SESSION_DRIVER' => null])['block_store']);
        $this->assertNull($this->configWith('session.php', ['SESSION_DRIVER' => 'file'])['block_store']);
    }

    public function test_unreachable_redis_fails_fast(): void
    {
        $default = $this->configWith('database.php', [])['redis']['default'];

        $this->assertSame(1, $default['timeout'], 'Without a timeout a dead Redis stalls every request for up to a minute.');
        $this->assertSame(1, $default['read_timeout']);
        $this->assertSame(1, $default['max_retries']);
    }

    public function test_dev_frontend_is_stateful_by_default(): void
    {
        $config = $this->configWith('sanctum.php', ['SANCTUM_STATEFUL_DOMAINS' => null]);

        $this->assertSame(['localhost:5173'], $config['stateful']);
    }

    /**
     * A typo in .env must not break registration: zero attempts would
     * refuse every correct code, a zero length would mail an empty code, and
     * more than 255 attempts overflows the attempts column.
     */
    #[DataProvider('outOfRangeCodeSettings')]
    public function test_out_of_range_code_settings_are_clamped(string $variable, string $value, string $key, int $expected): void
    {
        $config = $this->configWith('auth.php', [$variable => $value]);

        $this->assertSame($expected, $config['registration_code'][$key]);
    }

    /**
     * @return array<string, array{string, string, string, int}>
     */
    public static function outOfRangeCodeSettings(): array
    {
        return [
            // An empty, zero or mistyped length is the default 6, not the shortest 4 (owner, 2026-11-16):
            // a 4-digit reset code would be 100 times easier to guess.
            'zero length' => ['REGISTRATION_CODE_LENGTH', '0', 'length', 6],
            'empty length' => ['REGISTRATION_CODE_LENGTH', '', 'length', 6],
            'mistyped length' => ['REGISTRATION_CODE_LENGTH', 'six', 'length', 6],
            'too short a length' => ['REGISTRATION_CODE_LENGTH', '2', 'length', 4],
            'huge length' => ['REGISTRATION_CODE_LENGTH', '50', 'length', 12],
            // Empty, zero or mistyped expiry and attempts are their defaults too (review 2026-11-17, K2):
            // PHP reads '' as 0, and a 1-minute code or a single try would be useless.
            'zero expiry' => ['REGISTRATION_CODE_EXPIRES_MINUTES', '0', 'expires_minutes', 15],
            'zero attempts' => ['REGISTRATION_CODE_MAX_ATTEMPTS', '0', 'max_attempts', 5],
            'attempts over the column' => ['REGISTRATION_CODE_MAX_ATTEMPTS', '1000', 'max_attempts', 255],
        ];
    }

    public function test_the_plugins_are_read_from_their_production_databases_by_default(): void
    {
        $config = $this->configWith('database.php', [
            'DB_SKINRESTORER_DATABASE' => null,
            'DB_RUNEACTIVITY_DATABASE' => null,
            'DB_RUNEPOINTS_DATABASE' => null,
            'DB_LUCKPERMS_DATABASE' => null,
            'DB_LITEBANS_DATABASE' => null,
            'DB_RUNEFRIENDS_DATABASE' => null,
            'DB_RUNEWEB_DATABASE' => null,
        ]);

        $this->assertSame([
            'skinrestorer' => 'SkinRestorer',
            'runeactivity' => 'RuneActivity',
            'runepoints' => 'RunePoints',
            'luckperms' => 'LuckPerms',
            'litebans' => 'LiteBans',
            'runefriends' => 'RuneFriends',
            'runeweb' => 'RuneWeb',
        ], $config['plugins']);
    }

    public function test_runeactivity_days_are_cut_in_budapest_time_by_default(): void
    {
        $this->assertSame('Europe/Budapest', $this->configWith('runeactivity.php', ['RUNEACTIVITY_TIMEZONE' => null])['timezone']);
    }

    /**
     * Only Carbon reads the MySQL clock's zone, so every zone Carbon takes is
     * kept as written (an offset, lower case, an abbreviation), and only one
     * it refuses falls back to Budapest (review 2026-11-16, PLATFORM-2).
     *
     * @return array<string, array{string, string}>
     */
    public static function clockZones(): array
    {
        return [
            'a zone name' => ['Europe/Budapest', 'Europe/Budapest'],
            'an offset' => ['+01:00', '+01:00'],
            'lower case' => ['utc', 'utc'],
            'lower-case name' => ['europe/budapest', 'europe/budapest'],
            'an abbreviation' => ['CEST', 'CEST'],
            'a typo' => ['Europe/Budapset', 'Europe/Budapest'],
            'empty' => ['', 'Europe/Budapest'],
        ];
    }

    #[DataProvider('clockZones')]
    public function test_the_mysql_clock_zone_falls_back_only_when_carbon_refuses_it(string $value, string $expected): void
    {
        $config = $this->configWith('database.php', ['DB_GLOBAL_CLOCK_TIMEZONE' => $value]);

        $this->assertSame($expected, $config['connections']['global']['clock_timezone']);
    }

    public function test_a_mistyped_runeactivity_time_zone_falls_back_to_budapest(): void
    {
        $this->assertSame('Europe/Budapest', $this->configWith('runeactivity.php', ['RUNEACTIVITY_TIMEZONE' => 'Europe/Budapset'])['timezone']);
        $this->assertSame('UTC', $this->configWith('runeactivity.php', ['RUNEACTIVITY_TIMEZONE' => 'UTC'])['timezone']);
    }

    /**
     * A limit of 0 would lock the endpoint for everyone, so a zero, an empty
     * value or a typo in .env becomes the strictest working limit, 1.
     */
    #[DataProvider('brokenRateLimits')]
    public function test_a_broken_rate_limit_is_at_least_one(string $variable, string $value, string $limiter, string $key): void
    {
        $config = $this->configWith('rate_limits.php', [$variable => $value]);

        $this->assertSame(1, $config[$limiter][$key]);
    }

    /**
     * Review 2026-11-30, A4-3: (float) '' is 0.0, which would silently send no
     * error to Sentry at all; an empty or mistyped rate sends every error.
     */
    public function test_a_broken_sentry_sample_rate_sends_every_error(): void
    {
        foreach (['', 'egy', '1,0'] as $value) {
            $this->assertSame(1.0, $this->configWith('sentry.php', ['SENTRY_SAMPLE_RATE' => $value])['sample_rate'], "value '{$value}'");
        }

        $this->assertSame(0.25, $this->configWith('sentry.php', ['SENTRY_SAMPLE_RATE' => '0.25'])['sample_rate']);
        $this->assertSame(1.0, $this->configWith('sentry.php', ['SENTRY_SAMPLE_RATE' => '5'])['sample_rate']);
        $this->assertSame(1.0, $this->configWith('sentry.php', ['SENTRY_SAMPLE_RATE' => null])['sample_rate']);
    }

    public function test_a_broken_mail_cooldown_is_the_default_600_seconds(): void
    {
        // A cooldown is a wait, not a limit: the clamp's 1 would switch it off.
        foreach (['0', '-5', '', 'abc'] as $value) {
            $config = $this->configWith('rate_limits.php', ['RATE_LIMITS_REGISTRATION_MAIL_COOLDOWN_SECONDS' => $value]);

            $this->assertSame(600, $config['registration_mail']['cooldown_seconds'], "value '{$value}'");
        }

        $this->assertSame(60, $this->configWith('rate_limits.php', ['RATE_LIMITS_REGISTRATION_MAIL_COOLDOWN_SECONDS' => '60'])['registration_mail']['cooldown_seconds']);
    }

    /**
     * @return array<string, array{string, string, string, string}>
     */
    public static function brokenRateLimits(): array
    {
        $limits = [
            'RATE_LIMITS_REGISTER_PER_MINUTE' => ['register', 'per_minute'],
            'RATE_LIMITS_REGISTER_PER_HOUR' => ['register', 'per_hour'],
            'RATE_LIMITS_REGISTER_PER_DAY' => ['register', 'per_day'],
            'RATE_LIMITS_REGISTER_VERIFY_PER_MINUTE' => ['register_verify', 'per_minute'],
            'RATE_LIMITS_LOGIN_PER_MINUTE' => ['login', 'per_minute'],
            'RATE_LIMITS_LOGIN_PER_MINUTE_PER_IP' => ['login', 'per_minute_per_ip'],
            'RATE_LIMITS_LOGIN_FAILURES_PER_HOUR' => ['login_failures', 'per_hour'],
            'RATE_LIMITS_PASSWORD_CHANGE_PER_MINUTE' => ['password_change', 'per_minute'],
            'RATE_LIMITS_REGISTRATION_MAIL_PER_ADDRESS_PER_HOUR' => ['registration_mail', 'per_address_per_hour'],
            'RATE_LIMITS_PASSWORD_FORGOT_PER_MINUTE' => ['password_forgot', 'per_minute'],
            'RATE_LIMITS_PASSWORD_FORGOT_PER_HOUR' => ['password_forgot', 'per_hour'],
            'RATE_LIMITS_PASSWORD_FORGOT_PER_DAY' => ['password_forgot', 'per_day'],
            'RATE_LIMITS_PASSWORD_RESET_PER_MINUTE' => ['password_reset', 'per_minute'],
            'RATE_LIMITS_PASSWORD_RESET_GUESSES_PER_DAY' => ['password_reset_guesses', 'per_day'],
            'RATE_LIMITS_SKINS_PER_MINUTE' => ['skins', 'per_minute'],
            'RATE_LIMITS_PLAYER_SEARCH_PER_MINUTE' => ['player_search', 'per_minute'],
            'RATE_LIMITS_PLAYER_PROFILE_PER_MINUTE' => ['player_profile', 'per_minute'],
        ];

        $cases = [];

        foreach ($limits as $variable => [$limiter, $key]) {
            foreach (['zero' => '0', 'negative' => '-5', 'empty' => '', 'typo' => 'abc'] as $kind => $value) {
                $cases["{$variable} {$kind}"] = [$variable, $value, $limiter, $key];
            }
        }

        return $cases;
    }
}
