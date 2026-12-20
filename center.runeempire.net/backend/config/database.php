<?php

use Illuminate\Support\Str;

/*
 * Only the overrides; Laravel merges the rest from its own config/database.php.
 */
return [

    'connections' => [

        /*
         * The website's own database (the default connection): Laravel's tables
         * (cache, rate limits, migrations, API tokens), the pending
         * registrations, the ranks the shop sells, the staff log.
         * Declared whole, since Laravel merges connections by name: the
         * framework's mysql connection plus the same 5 s timeout as global.
         */
        'mysql' => [
            'driver' => 'mysql',
            'host' => env('DB_HOST', '127.0.0.1'),
            'port' => env('DB_PORT', '3954'),
            'database' => env('DB_DATABASE', 'Center'),
            'username' => env('DB_USERNAME', 'root'),
            'password' => env('DB_PASSWORD', ''),
            'charset' => 'utf8mb4',
            'collation' => 'utf8mb4_unicode_ci',
            'prefix' => '',
            'prefix_indexes' => true,
            'strict' => true,
            'engine' => null,
            'options' => [PDO::ATTR_TIMEOUT => 5],
            // A failed query's message goes to the log and to Sentry: without its values (password hashes, e-mails).
            'mask_bindings_in_exception_messages' => true,
        ],

        /*
         * The network's shared Auth database: accounts (created by the website,
         * read by the game's auth plugin) and RuneAuth's account_locks.
         * The website creates no tables here; its user needs only SELECT,
         * INSERT and UPDATE on accounts and SELECT on account_locks.
         */
        'global' => [
            'driver' => env('DB_GLOBAL_DRIVER', 'mysql'),
            'host' => env('DB_GLOBAL_HOST', '127.0.0.1'),
            'port' => env('DB_GLOBAL_PORT', '3951'),
            'database' => env('DB_GLOBAL_DATABASE', 'Auth'),
            'username' => env('DB_GLOBAL_USERNAME', 'root'),
            'password' => env('DB_GLOBAL_PASSWORD', ''),
            'charset' => 'utf8mb4',
            'collation' => 'utf8mb4_unicode_ci',
            'prefix' => '',
            'prefix_indexes' => true,
            'strict' => true,
            'engine' => null,
            // A database that refuses the connection fails within seconds; PHP's own default would hold every
            // login and /api/auth/me request for up to a minute. One that accepts it and then goes silent is
            // cut off only by the server's php.ini (mysqlnd.net_read_timeout), at every try of every query.
            'options' => [PDO::ATTR_TIMEOUT => 5],
            // A failed query's message goes to the log and to Sentry: without its values (password hashes, e-mails).
            'mask_bindings_in_exception_messages' => true,
            // The time zone of the MySQL server's own clock (CURRENT_TIMESTAMP
            // defaults such as accounts.created_at). Not Laravel's 'timezone'
            // key, which would change that clock for the website's inserts.
            // Only Carbon reads it, so any zone PHP takes is kept as written
            // (an offset, lower case); one PHP refuses (a typo, empty) falls
            // back to Budapest, the server's clock, instead of breaking every
            // answer that carries an account.
            'clock_timezone' => (static function (mixed $zone): string {
                try {
                    new DateTimeZone((string) $zone);

                    return (string) $zone;
                } catch (Exception) {
                    return 'Europe/Budapest';
                }
            })(env('DB_GLOBAL_CLOCK_TIMEZONE', 'Europe/Budapest')),
        ],

    ],

    /*
    |--------------------------------------------------------------------------
    | Plugin Databases
    |--------------------------------------------------------------------------
    |
    | The game plugins' databases the website reads, on the same MySQL server
    | as Auth. They are read through the global connection with the database
    | name in front of the table (SkinRestorer.players), so one request opens
    | one connection however many plugins it reads.
    |
    */

    'plugins' => [
        'skinrestorer' => env('DB_SKINRESTORER_DATABASE', 'SkinRestorer'),
        'runeactivity' => env('DB_RUNEACTIVITY_DATABASE', 'RuneActivity'),
        'runepoints' => env('DB_RUNEPOINTS_DATABASE', 'RunePoints'),
        'luckperms' => env('DB_LUCKPERMS_DATABASE', 'LuckPerms'),
        'litebans' => env('DB_LITEBANS_DATABASE', 'LiteBans'),
        'runefriends' => env('DB_RUNEFRIENDS_DATABASE', 'RuneFriends'),
        'runeweb' => env('DB_RUNEWEB_DATABASE', 'RuneWeb'),
    ],

    /*
     * Redis holds the sessions. Laravel merges only "connections" for this file,
     * so the whole redis block is declared here; two things differ from the
     * framework's: the session index defaults to 3 (the instance is shared with
     * Pterodactyl and others, whose Laravel apps use 0 and 1), and a dead Redis
     * fails within about a second instead of stalling every request.
     */
    'redis' => [

        'client' => env('REDIS_CLIENT', 'phpredis'),

        'options' => [
            'cluster' => env('REDIS_CLUSTER', 'redis'),
            'prefix' => env('REDIS_PREFIX', Str::slug((string) env('APP_NAME', 'laravel')).'-database-'),
            'persistent' => env('REDIS_PERSISTENT', false),
        ],

        'default' => [
            'url' => env('REDIS_URL'),
            'host' => env('REDIS_HOST', '127.0.0.1'),
            'username' => env('REDIS_USERNAME'),
            'password' => env('REDIS_PASSWORD'),
            'port' => env('REDIS_PORT', '6379'),
            // An empty or mistyped index, or one Redis does not have (it has 0-15), would be read as 0, which Pterodactyl uses (and empties).
            'database' => is_numeric(env('REDIS_DB')) && env('REDIS_DB') >= 0 && env('REDIS_DB') <= 15 ? env('REDIS_DB') : '3',
            'timeout' => 1,
            'read_timeout' => 1,
            'max_retries' => 1,
            'backoff_algorithm' => env('REDIS_BACKOFF_ALGORITHM', 'decorrelated_jitter'),
            'backoff_base' => env('REDIS_BACKOFF_BASE', 100),
            'backoff_cap' => env('REDIS_BACKOFF_CAP', 1000),
            'command_retries' => env('REDIS_COMMAND_RETRIES', 0),
        ],

        /*
         * The Redis the game servers listen on (App\Support\GameRedis publishes
         * on it). Empty REDIS_GAME_* keys mean the website's own Redis, which is
         * the game's in production; "?:" and not env()'s default, because a key
         * that is present but empty returns ''. The prefix is empty: the default
         * connection's prefix is put in front of a PUBLISH channel too
         * ("runecenter-database-<channel>"), and RunePoints listens on the bare
         * name. No `database` key: pub/sub ignores the database number, and
         * phpredis sends SELECT only when the key is set, which a PUBLISH-only
         * ACL user on the game's Redis would be refused.
         */
        'game' => [
            'host' => env('REDIS_GAME_HOST') ?: env('REDIS_HOST', '127.0.0.1'),
            'username' => env('REDIS_GAME_USERNAME') ?: env('REDIS_USERNAME'),
            'password' => env('REDIS_GAME_PASSWORD') ?: env('REDIS_PASSWORD'),
            'port' => env('REDIS_GAME_PORT') ?: env('REDIS_PORT', '6379'),
            'timeout' => 1,
            'read_timeout' => 1,
            'max_retries' => 1,
            'backoff_algorithm' => env('REDIS_BACKOFF_ALGORITHM', 'decorrelated_jitter'),
            'backoff_base' => env('REDIS_BACKOFF_BASE', 100),
            'backoff_cap' => env('REDIS_BACKOFF_CAP', 1000),
            'command_retries' => env('REDIS_COMMAND_RETRIES', 0),
            'options' => ['prefix' => ''],
        ],

    ],

];
