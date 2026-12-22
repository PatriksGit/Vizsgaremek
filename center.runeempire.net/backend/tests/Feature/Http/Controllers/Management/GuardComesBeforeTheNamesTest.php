<?php

namespace Tests\Feature\Http\Controllers\Management;

use App\Models\Account;
use App\Models\Rank;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Support\SignsInToManagement;
use Tests\TestCase;

/** A logged-in player without the management node asks the management routes about names that do not exist. */
class GuardComesBeforeTheNamesTest extends TestCase
{
    use LazilyRefreshDatabase, SignsInToManagement;

    private function ask(string $path): string
    {
        Account::factory()->create(['username' => 'celpont', 'display_name' => 'Celpont']);
        Rank::factory()->create(['group' => 'caster']);
        $this->logInOnWebsite(Account::factory()->withPassword('titkos-jelszo')->create());

        $response = $this->getJson('/api/management/'.$path, self::FROM_WEBSITE);

        return $response->getStatusCode().' '.$response->json('code');
    }

    #[DataProvider('missing')]
    public function test_a_name_that_does_not_exist_is_forbidden(string $path): void
    {
        $this->assertSame('403 management.forbidden', $this->ask($path), 'a player gets an answer from behind the management guard');
    }

    /** @return array<string, array{string}> */
    public static function missing(): array
    {
        return ['player' => ['players/Nincsilyen'], 'rank' => ['ranks/nincsilyen']];
    }

    public function test_a_name_that_exists_is_forbidden(): void
    {
        $this->assertSame('403 management.forbidden', $this->ask('players/Celpont'));
    }
}
