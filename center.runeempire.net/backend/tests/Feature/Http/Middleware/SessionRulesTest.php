<?php

namespace Tests\Feature\Http\Middleware;

use App\Models\Account;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

/** Rules of the session and the password checks that no other test holds. */
class SessionRulesTest extends TestCase
{
    use LazilyRefreshDatabase;

    /** The lock ends the whole session, a Google sign-in for the management included, not only the login in it. */
    public function test_a_lock_leaves_nothing_of_the_session(): void
    {
        $account = Account::factory()->withPassword('titkos-jelszo')->create(['display_name' => 'PatrikT']);
        $this->postJson('/api/auth/login', ['username' => 'PatrikT', 'password' => 'titkos-jelszo'], self::FROM_WEBSITE)->assertOk();
        $this->app['session']->driver()->put('left_behind', true);
        $this->app['session']->driver()->save();
        $session = $this->lastSessionId();
        $this->blockAccount($account, ['locked' => true]);

        $this->asBrowserWithSession($session)->getJson('/api/auth/me', self::FROM_WEBSITE)->assertExactJson(['data' => null]);

        $this->assertNotSame($session, $this->lastSessionId());
        $this->assertFalse($this->app['session']->driver()->has('left_behind'));
    }

    /** The one read that must give a browser with a dead cookie a session again. */
    public function test_the_csrf_cookie_route_restarts_a_dead_session(): void
    {
        $answer = $this->asBrowserWithSession(Str::random(40))->getJson('/api/sanctum/csrf-cookie', self::FROM_WEBSITE)->assertNoContent();

        $names = array_map(fn ($cookie): string => $cookie->getName(), $answer->headers->getCookies());
        $this->assertContains('XSRF-TOKEN', $names);
    }

    /** An oversized password never reaches argon2, here as at the login. */
    public function test_the_current_password_is_capped_before_hashing(): void
    {
        $this->actingAs(Account::factory()->create(), 'web');
        $tooLong = str_repeat('a', Account::PASSWORD_INPUT_MAX_LENGTH + 1);
        $message = ['current_password' => 'Jelenlegi jelszó legfeljebb 128 karakter lehet.'];

        $this->putJson('/api/auth/password', ['current_password' => $tooLong, 'password' => 'uj-titkos-jelszo', 'password_confirmation' => 'uj-titkos-jelszo'], self::FROM_WEBSITE)
            ->assertUnprocessable()->assertJsonValidationErrors($message);
        $this->postJson('/api/auth/two-factor/enable', ['current_password' => $tooLong, 'code' => '123456'], self::FROM_WEBSITE)
            ->assertUnprocessable()->assertJsonValidationErrors($message);
    }
}
