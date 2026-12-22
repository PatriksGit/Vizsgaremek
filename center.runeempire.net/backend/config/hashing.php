<?php

/*
 * Only the overrides; Laravel merges the rest from its own config/hashing.php.
 *
 * Passwords are verified by the game's auth plugin too (the in-game
 * /login), so they must be argon2id.
 */
return [

    'driver' => 'argon2id',

    // RuneAuth takes a hash outside these ranges as a wrong password (its Argon2Policy), so the player could log in
    // here but not in game. A typo or an empty value falls back to the default.
    'argon' => (static function (): array {
        $setting = static function (string $name, int $default, int $min, int $max): int {
            $value = (int) env($name, $default);

            return $value >= $min && $value <= $max ? $value : $default;
        };

        return [
            'memory' => $setting('PASSWORD_ARGON2_MEMORY_KIB', 131072, 8192, 262144),
            'threads' => $setting('PASSWORD_ARGON2_PARALLELISM', 4, 1, 16),
            'time' => $setting('PASSWORD_ARGON2_ITERATIONS', 3, 1, 10),
            'verify' => true,
        ];
    })(),

    /*
     * Never rewrite a hash on login: the accounts table is shared with the
     * game's auth plugin, and logging in must not write to it.
     */
    'rehash_on_login' => false,

];
