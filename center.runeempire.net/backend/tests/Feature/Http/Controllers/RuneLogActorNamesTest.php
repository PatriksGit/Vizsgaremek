<?php

namespace Tests\Feature\Http\Controllers;

use App\Models\Account;
use App\Support\PluginDatabase;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * RunePoints writes CONSOLE, API or a plugin's name as the actor; all of them are also valid player names, so whoever
 * registers such a name must not appear in everybody's Napló as the one who gave or took the runes.
 */
class RuneLogActorNamesTest extends TestCase
{
    use LazilyRefreshDatabase;

    private Account $victim;

    protected function setUp(): void
    {
        parent::setUp();

        $this->victim = Account::factory()->create(['display_name' => 'Steve']);
        foreach ([['TAKE', 200, '10:00'], ['GIVE', 500, '09:00']] as [$kind, $amount, $time]) {
            foreach (['CONSOLE' => '01', 'AxAuctions' => '02', 'API' => '03', 'Rcon' => '04'] as $actor => $second) {
                PluginDatabase::table('runepoints', 'transactions')->insert([
                    'id' => fake()->uuid(), 'uuid' => $this->victim->uuid, 'kind' => $kind, 'amount' => $amount, 'balance_after' => 1000,
                    'actor' => $actor, 'source' => 'lobby', 'created_at' => "2026-12-10 {$time}:{$second}",
                ]);
            }
        }
    }

    /** Through the real registration route: the name rule lets these names through. */
    private function register(string $name): void
    {
        $this->postJson('/api/auth/register', [
            'display_name' => $name, 'terms' => true, 'age_confirmed' => true, 'email' => 'attacker@example.com',
            'password' => 'Correct-Horse-9', 'password_confirmation' => 'Correct-Horse-9',
        ], self::FROM_WEBSITE)->assertAccepted();
        Account::factory()->create(['display_name' => $name]);
    }

    /**
     * @return list<array{string, string|null}>
     */
    private function victimsLog(): array
    {
        $rows = $this->actingAs($this->victim)->getJson('/api/me/rune-log')->assertOk()->json('data');

        return array_map(fn (array $row): array => [$row['kind'], $row['by']], $rows);
    }

    private const array HONEST = [
        ['purchase', null], ['purchase', null], ['purchase', null], ['purchase', null],
        ['credit', null], ['credit', null], ['credit', null], ['credit', null],
    ];

    #[DataProvider('actorNames')]
    public function test_an_account_named_like_a_system_actor_is_not_shown_as_the_giver_or_taker(string $name): void
    {
        $this->register($name);

        $this->assertSame(self::HONEST, $this->victimsLog(), "the account {$name} shows as the giver and taker of another player's runes");
    }

    /**
     * @return array<string, array{string}>
     */
    public static function actorNames(): array
    {
        return ['the console' => ['CONSOLE'], 'the console in another case' => ['console'], 'a plugin' => ['AxAuctions'], 'an unknown plugin' => ['API'], 'RCON' => ['Rcon']];
    }

    public function test_another_account_changes_nothing_in_the_log(): void
    {
        $this->register('Attacker');

        $this->assertSame(self::HONEST, $this->victimsLog());
    }
}
