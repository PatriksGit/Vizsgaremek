<?php

namespace Tests\Feature\Bootstrap;

use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Exceptions;
use Tests\TestCase;

/**
 * One request of a session runs at a time (config/session.php `block`). A second one that waited in vain is
 * told so, and it is no fault of the site: not an "unexpected error", not a report per waiting request.
 * Only the wait is shortened, to 1 s.
 */
class BusySessionAnswerTest extends TestCase
{
    use LazilyRefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['app.debug' => false, 'session.block_wait_seconds' => 1]);
        Exceptions::fake();
    }

    private function guestSession(): string
    {
        $this->getJson('/api/auth/me', self::FROM_WEBSITE)->assertOk();

        return $this->lastSessionId();
    }

    public function test_a_tab_that_waited_in_vain_is_told_to_try_again(): void
    {
        $session = $this->guestSession();
        // The same browser's other tab has a slow request under way.
        $this->assertTrue(Cache::store(config('session.block_store'))->lock('session:'.$session, 10)->get());

        $answer = $this->asBrowserWithSession($session)->getJson('/api/auth/me', self::FROM_WEBSITE);

        $this->assertSame([503, 'service_unavailable'], [$answer->status(), $answer->json('code')], (string) $answer->getContent());
    }

    public function test_a_free_session_is_answered(): void
    {
        $this->asBrowserWithSession($this->guestSession())->getJson('/api/auth/me', self::FROM_WEBSITE)->assertOk();
        Exceptions::assertNothingReported();
    }
}
