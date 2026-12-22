<?php

namespace Tests\Feature\Http\Controllers\Management;

use App\Models\Account;
use App\Models\ManagementAction;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Sleep;
use Tests\Support\SignsInToManagement;
use Tests\TestCase;

/**
 * Two managers handle the same ticket and set the same new address. The second one's request passed the
 * validation and waits for the first one's lock; the first change lands meanwhile.
 */
class TwoManagersSetTheSameEmailTest extends TestCase
{
    use LazilyRefreshDatabase, SignsInToManagement;

    /** @return array{int, list<array{string|null, string|null}>} the answer and this request's log rows (old, new) */
    private function secondChange(bool $firstLandsMeanwhile): array
    {
        config(['cache.default' => 'database']);
        $manager = Account::factory()->withPassword('titkos-jelszo')->create(['display_name' => 'Boss']);
        $player = Account::factory()->create(['display_name' => 'Jatekos', 'email' => 'old@example.com']);
        $this->signInAsManager($manager);

        if ($firstLandsMeanwhile) {
            $lock = Cache::lock('password-reset-address:'.$player->id, 120);
            $this->assertTrue($lock->get());
            Sleep::fake();
            Sleep::whenFakingSleep(function () use ($player, $lock): void {
                Account::query()->whereKey($player->id)->update(['email' => 'new@example.com']);
                $lock->release();
            });
        }

        $status = $this->putJson('/api/management/players/Jatekos/email', ['email' => 'new@example.com'], self::FROM_WEBSITE)->getStatusCode();
        $this->assertSame('new@example.com', $player->fresh()->email);

        return [$status, ManagementAction::query()->get()->map(fn (ManagementAction $row): array => [$row->old_value, $row->new_value])->all()];
    }

    public function test_the_second_one_is_refused_and_not_logged(): void
    {
        $this->assertSame([422, []], $this->secondChange(firstLandsMeanwhile: true), 'the staff log holds a change from an address to the very same address');
    }

    public function test_one_manager_alone_is_logged(): void
    {
        $this->assertSame([200, [['old@example.com', 'new@example.com']]], $this->secondChange(firstLandsMeanwhile: false));
    }
}
