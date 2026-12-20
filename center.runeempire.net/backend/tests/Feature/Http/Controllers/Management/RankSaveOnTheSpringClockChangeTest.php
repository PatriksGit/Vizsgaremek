<?php

namespace Tests\Feature\Http\Controllers\Management;

use App\Models\Account;
use App\Models\Manager;
use App\Models\Rank;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Tests\Support\SignsInToManagement;
use Tests\TestCase;

/**
 * Ranks and managers keep their times in TIMESTAMP columns. Laravel sends UTC, MySQL reads it as its own
 * Budapest clock, and on the spring changeover that clock has no 02:00-03:00. Needs a MySQL whose clock is
 * Europe/Budapest, as in production.
 */
class RankSaveOnTheSpringClockChangeTest extends TestCase
{
    use LazilyRefreshDatabase, SignsInToManagement;

    private function renameAt(string $utc): int
    {
        $this->travelTo(CarbonImmutable::parse($utc, 'UTC'));
        $manager = Account::factory()->withPassword('titkos-jelszo')->create(['display_name' => 'Boss']);
        Rank::factory()->withPrices([30 => 300])->create(['group' => 'archmage', 'name' => 'Archmage', 'details' => 'a', 'season_ends_at' => null, 'created_at' => '2027-01-01 10:00:00', 'updated_at' => '2027-01-01 10:00:00']);
        // Listed long ago: the row itself must not fall into the missing hour.
        Manager::query()->insert(['email' => 'boss@example.com', 'created_at' => '2027-01-01 10:00:00', 'updated_at' => '2027-01-01 10:00:00']);
        $this->grantManagementPermission($manager);
        $this->logInOnWebsite($manager);
        $this->giveManagementGrant($manager);

        return $this->putJson('/api/management/ranks/archmage', [
            'name' => 'Főmágus', 'details' => 'a', 'prices' => [['days' => 30, 'runes' => 300]], 'color' => null, 'season_ends_on' => null,
        ], self::FROM_WEBSITE)->status();
    }

    public function test_a_rank_can_be_saved_in_the_skipped_hour(): void
    {
        // 04:30 in Budapest on the day the clocks go forward.
        $this->assertSame(200, $this->renameAt('2027-03-28 02:30:00'), 'a manager renames a rank');
        $this->assertSame('Főmágus', Rank::query()->value('name'));
    }

    public function test_a_rank_can_be_saved_an_hour_later(): void
    {
        $this->assertSame(200, $this->renameAt('2027-03-28 03:30:00'));
        $this->assertSame('Főmágus', Rank::query()->value('name'));
    }
}
