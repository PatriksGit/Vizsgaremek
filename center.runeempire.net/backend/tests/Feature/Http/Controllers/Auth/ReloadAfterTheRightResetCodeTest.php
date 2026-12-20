<?php

namespace Tests\Feature\Http\Controllers\Auth;

use App\Models\Account;
use App\Notifications\PasswordResetCodeNotification;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Notifications\AnonymousNotifiable;
use Illuminate\Support\Facades\Notification;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * The player typed the right reset code, then the page was reloaded (or the answer was lost) before the new
 * password was saved. The page starts again at the address: the player must be able to go on.
 * Cache, limits and locks in the database, as in production; the cooldown is the production 600 s.
 */
class ReloadAfterTheRightResetCodeTest extends TestCase
{
    use LazilyRefreshDatabase;

    private mixed $saved = null;

    protected function setUp(): void
    {
        $this->saved = $_SERVER['CACHE_STORE'] ?? null;
        $_SERVER['CACHE_STORE'] = 'database';
        parent::setUp();
        $this->assertSame('database', config('cache.default'));
        config(['rate_limits.registration_mail.cooldown_seconds' => 600]);
        $this->assertDatabaseCount('cache_locks', 0);
        Notification::fake();
    }

    protected function tearDown(): void
    {
        parent::tearDown();
        $_SERVER['CACHE_STORE'] = $this->saved;
    }

    private function forgot(): TestResponse
    {
        return $this->postJson('/api/auth/password/forgot', ['email' => 'patrik@example.com'], self::FROM_WEBSITE);
    }

    private function verify(string $code): TestResponse
    {
        return $this->postJson('/api/auth/password/forgot/verify', ['email' => 'patrik@example.com', 'code' => $code], self::FROM_WEBSITE);
    }

    private function newestCode(): string
    {
        return Notification::sent(new AnonymousNotifiable, PasswordResetCodeNotification::class)->last()->code;
    }

    /** What the page does after a reload: asks for a code, and when the cooldown refuses it, offers to type the mailed one. */
    private function goesOnAfterAReload(): int
    {
        if ($this->forgot()->getStatusCode() === 429) {
            return $this->verify($this->newestCode())->getStatusCode();
        }

        return $this->verify($this->newestCode())->getStatusCode();
    }

    public function test_a_reload_after_the_right_code_can_start_again(): void
    {
        Account::factory()->create(['display_name' => 'PatrikT', 'email' => 'patrik@example.com']);
        $this->forgot()->assertAccepted();
        $this->travel(1)->minutes();
        $this->verify($this->newestCode())->assertOk();
        $this->travel(1)->minutes();

        $this->assertSame(200, $this->goesOnAfterAReload(), 'the only code offered is the used one, and no new one is mailed');
    }

    /** The same reload one step earlier: the code is not used yet. */
    public function test_a_reload_before_the_code_can_go_on(): void
    {
        Account::factory()->create(['display_name' => 'PatrikT', 'email' => 'patrik@example.com']);
        $this->forgot()->assertAccepted();
        $this->travel(2)->minutes();

        $this->assertSame(200, $this->goesOnAfterAReload());
    }
}
