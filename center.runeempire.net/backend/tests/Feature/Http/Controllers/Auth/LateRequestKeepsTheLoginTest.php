<?php

namespace Tests\Feature\Http\Controllers\Auth;

use App\Models\Account;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * Two windows of one browser: one changes the password (or logs in), the other's request left with the same
 * cookie before that answer came. The session lock (config/session.php `block`) always runs it second. Its answer
 * must not take away the new session's cookie.
 */
class LateRequestKeepsTheLoginTest extends TestCase
{
    use LazilyRefreshDatabase;

    /** The browser's session cookie: the last answer's Set-Cookie wins. */
    private string $cookie = '';

    private string $sessions;

    protected function setUp(): void
    {
        parent::setUp();

        // A store that keeps sessions between requests and sends their cookie, without needing Redis here.
        $this->sessions = sys_get_temp_dir().'/center-sessions-'.bin2hex(random_bytes(6));
        File::makeDirectory($this->sessions);
        config(['session.driver' => 'file', 'session.files' => $this->sessions, 'session.block' => false]);
        Account::factory()->withPassword('regi-jelszo')->create(['display_name' => 'PatrikT']);
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->sessions);

        parent::tearDown();
    }

    private function send(string $cookieSent, string $method, string $uri, array $body = []): TestResponse
    {
        $answer = $this->asBrowserWithSession($cookieSent)->json($method, $uri, $body, self::FROM_WEBSITE);

        foreach ($answer->headers->getCookies() as $cookie) {
            if ($cookie->getName() === config('session.cookie')) {
                $this->cookie = $this->lastSessionId();
            }
        }

        return $answer;
    }

    private function loggedIn(): bool
    {
        return $this->send($this->cookie, 'GET', '/api/auth/me')->json('data.username') === 'patrikt';
    }

    private function login(): TestResponse
    {
        return $this->send($this->cookie, 'POST', '/api/auth/login', ['username' => 'PatrikT', 'password' => 'regi-jelszo']);
    }

    private function changePassword(): TestResponse
    {
        return $this->send($this->cookie, 'PUT', '/api/auth/password', [
            'current_password' => 'regi-jelszo', 'password' => 'uj-titkos-jelszo', 'password_confirmation' => 'uj-titkos-jelszo',
        ]);
    }

    /** @return array<string, array{string}> */
    public static function otherRequests(): array
    {
        return ['session check' => ['/api/auth/me'], 'overview poll' => ['/api/me/stats'], 'public list' => ['/api/ranks']];
    }

    #[DataProvider('otherRequests')]
    public function test_a_late_request_does_not_undo_a_password_change(string $uri): void
    {
        $this->send('', 'GET', '/api/auth/me');
        $this->login()->assertOk();
        $before = $this->cookie;

        $this->changePassword()->assertNoContent();
        $this->send($before, 'GET', $uri); // sent before the answer above, held back by the session's lock

        $this->assertTrue($this->loggedIn(), 'the browser that changed the password was logged out by its own other window');
    }

    public function test_a_late_request_does_not_undo_a_login(): void
    {
        $this->send('', 'GET', '/api/auth/me');
        $before = $this->cookie;

        $this->login()->assertOk();
        $this->send($before, 'GET', '/api/auth/me');

        $this->assertTrue($this->loggedIn(), 'the login was undone by the browser\'s own other window');
    }

    public function test_a_request_with_the_new_cookie_stays_logged_in(): void
    {
        $this->send('', 'GET', '/api/auth/me');
        $this->login()->assertOk();
        $this->changePassword()->assertNoContent();
        $this->send($this->cookie, 'GET', '/api/auth/me'); // sent after the answer, with the new cookie

        $this->assertTrue($this->loggedIn());
    }

    /** The browser kept its cookie but the session is gone (Redis was restarted): the code step must still find the password step. */
    public function test_a_two_factor_login_works_with_a_dead_cookie(): void
    {
        $this->enableTwoFactor(Account::query()->where('username', 'patrikt')->firstOrFail());
        $this->cookie = Str::random(40);

        $this->login()->assertAccepted();
        $this->send($this->cookie, 'POST', '/api/auth/login/two-factor', ['code' => $this->totp()])->assertOk();

        $this->assertTrue($this->loggedIn());
    }

    /** The same dead cookie at the registration: the session must remember that this browser started it. */
    public function test_a_registration_with_a_dead_cookie_is_remembered_as_this_browsers(): void
    {
        Notification::fake();
        $this->cookie = Str::random(40);

        $this->send($this->cookie, 'POST', '/api/auth/register', [
            'display_name' => 'Anna', 'email' => 'anna@example.com', 'password' => 'titkos-jelszo',
            'password_confirmation' => 'titkos-jelszo', 'terms' => true, 'age_confirmed' => true,
        ])->assertAccepted();
        $this->send($this->cookie, 'GET', '/api/auth/me');

        $this->assertTrue($this->app['session']->driver()->has('registration_owner'));
    }
}
