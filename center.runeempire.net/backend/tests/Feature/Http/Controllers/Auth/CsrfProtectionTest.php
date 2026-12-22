<?php

namespace Tests\Feature\Http\Controllers\Auth;

use App\Models\Account;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Tests\TestCase;

/**
 * The framework skips the CSRF check while the environment is `testing`, so no other test notices if it is gone.
 * Here it runs as in production.
 */
class CsrfProtectionTest extends TestCase
{
    use LazilyRefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->app['env'] = 'production';
        $this->actingAs(Account::factory()->create(), 'web');
    }

    protected function tearDown(): void
    {
        $this->app['env'] = 'testing';
        parent::tearDown();
    }

    public function test_a_write_without_the_token_is_refused(): void
    {
        $this->postJson('/api/auth/logout', [], self::FROM_WEBSITE)->assertStatus(419)->assertJsonPath('code', 'session_expired');

        $this->assertAuthenticated('web');
    }

    public function test_another_origin_gets_no_session_even_with_the_cookie(): void
    {
        $this->app['env'] = 'testing';
        Account::factory()->withPassword('titkos-jelszo')->create(['display_name' => 'PatrikT']);
        $this->app['auth']->forgetGuards();
        $this->postJson('/api/auth/login', ['username' => 'PatrikT', 'password' => 'titkos-jelszo'], self::FROM_WEBSITE)->assertOk();
        $this->asBrowserWithSession($this->lastSessionId());
        $this->app['env'] = 'production';

        $this->app['auth']->forgetGuards();
        $this->postJson('/api/auth/logout', [], ['Origin' => 'https://gonosz.example', 'Referer' => 'https://gonosz.example/'])->assertUnauthorized();

        // The same cookie from the website is a login, and still is one.
        $this->app['auth']->forgetGuards();
        $this->assertNotNull($this->getJson('/api/auth/me', self::FROM_WEBSITE)->assertOk()->json('data'));
    }

    public function test_a_write_with_the_token_goes_through(): void
    {
        $this->getJson('/api/auth/me', self::FROM_WEBSITE)->assertOk();
        $token = $this->app['session']->driver()->token();

        $this->postJson('/api/auth/logout', [], self::FROM_WEBSITE + ['X-CSRF-TOKEN' => $token])->assertNoContent();
    }
}
