<?php

namespace Tests\Feature\Config;

use App\Models\Account;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * An argon2 setting mistyped upwards or below RuneAuth's floor still makes a hash PHP accepts, but RuneAuth
 * (Argon2Policy) takes it as a wrong password: the player logs in here and never again in game.
 */
class HashSettingsTheGameAcceptsTest extends TestCase
{
    use LazilyRefreshDatabase;

    /** @param array<string, string> $values */
    private function useHashingEnv(array $values): void
    {
        $saved = array_intersect_key($_SERVER, $values);

        try {
            $_SERVER = [...$_SERVER, ...$values];
            $argon = (require config_path('hashing.php'))['argon'];
        } finally {
            $_SERVER = [...array_diff_key($_SERVER, $values), ...$saved];
        }

        config(['hashing.argon' => $argon]);
        $this->app['hash']->forgetDrivers();
    }

    /** @param array<string, string> $values */
    private function assertTheChangedPasswordWorksInGame(array $values): void
    {
        $account = Account::factory()->withPassword('regi-jelszo')->create(['display_name' => 'PatrikT']);
        $this->useHashingEnv($values);

        $this->actingAs($account, 'web')->putJson('/api/auth/password', [
            'current_password' => 'regi-jelszo', 'password' => 'uj-titkos-jelszo', 'password_confirmation' => 'uj-titkos-jelszo',
        ], self::FROM_WEBSITE)->assertNoContent();

        $hash = $account->fresh()->password_hash;
        $this->assertSame(1, preg_match('/^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$/', $hash, $parts));
        // RuneAuth's Argon2Policy: m 8192-262144, t 1-10, p 1-16; anything else is a wrong password in game.
        $this->assertTrue(
            $parts[1] >= 8192 && $parts[1] <= 262144 && $parts[2] >= 1 && $parts[2] <= 10 && $parts[3] >= 1 && $parts[3] <= 16,
            "RuneAuth refuses this hash in game: m={$parts[1]}, t={$parts[2]}, p={$parts[3]}",
        );
    }

    /** @return array<string, array{array<string, string>}> */
    public static function typos(): array
    {
        $good = ['PASSWORD_ARGON2_MEMORY_KIB' => '16384', 'PASSWORD_ARGON2_ITERATIONS' => '1', 'PASSWORD_ARGON2_PARALLELISM' => '4'];

        return [
            'memory a digit short' => [['PASSWORD_ARGON2_MEMORY_KIB' => '1310'] + $good],
            'memory too large' => [['PASSWORD_ARGON2_MEMORY_KIB' => '310720'] + $good],
            'iterations 3 typed as 33' => [['PASSWORD_ARGON2_ITERATIONS' => '33'] + $good],
            'threads 4 typed as 44' => [['PASSWORD_ARGON2_PARALLELISM' => '44'] + $good],
        ];
    }

    /** @param array<string, string> $values */
    #[DataProvider('typos')]
    public function test_a_typo_still_makes_a_hash_the_game_accepts(array $values): void
    {
        $this->assertTheChangedPasswordWorksInGame($values);
    }

    public function test_settings_in_range_make_a_hash_the_game_accepts(): void
    {
        $this->assertTheChangedPasswordWorksInGame(['PASSWORD_ARGON2_MEMORY_KIB' => '131072', 'PASSWORD_ARGON2_ITERATIONS' => '3', 'PASSWORD_ARGON2_PARALLELISM' => '4']);
    }
}
