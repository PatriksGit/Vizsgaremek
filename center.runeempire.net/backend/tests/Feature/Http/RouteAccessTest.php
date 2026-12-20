<?php

namespace Tests\Feature\Http;

use App\Models\Account;
use App\Models\Rank;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Routing\Route as RegisteredRoute;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Route;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Support\SignsInToManagement;
use Tests\TestCase;

/**
 * Who may use which route: every route the app registers (packages included), asked by five
 * actors. Each request has an empty body, so a write that needs one answers the actor it lets in
 * with 422; the others answer as their row says. A route missing from ROUTES turns every data set red, so a new one cannot go out before
 * somebody wrote down who may use it.
 */
class RouteAccessTest extends TestCase
{
    use LazilyRefreshDatabase;
    use SignsInToManagement;

    /** The columns of a row below. */
    private const ACTORS = ['guest', 'player', 'manager without Google', 'manager', 'locked account'];

    private const FORBIDDEN = '403 management.forbidden';

    private const GOOGLE_FIRST = '403 management.sign_in_required';

    /** Anyone gets the same answer. */
    private static function open(string $answer): array
    {
        return array_fill(0, 5, $answer);
    }

    /** Any logged-in player; a locked account counts as a guest. */
    private static function login(string $answer): array
    {
        return ['401 unauthenticated', $answer, $answer, $answer, '401 unauthenticated'];
    }

    /** Only with all three keys: the login, the LuckPerms node and the Google sign-in. */
    private static function management(string $answer): array
    {
        return ['401 unauthenticated', self::FORBIDDEN, self::GOOGLE_FIRST, $answer, '401 unauthenticated'];
    }

    /** @return array<string, array<int, string>> the route => the answer each actor gets */
    private static function routes(): array
    {
        return [
            // Packages and the framework.
            'GET api/sanctum/csrf-cookie' => self::open('204'),
            'GET up' => self::open('200'),
            'GET docs/api' => self::open('403'),
            'GET docs/api.json' => self::open('403'),
            // The private disk's signed links: nobody is ever given one (404 in production).
            'GET storage/{path}' => self::open('403'),
            'PUT storage/{path}' => self::open('403'),

            // Public.
            'GET api/discord-widget' => self::open('503 discord.unavailable'),
            'GET api/players/{player}/skin' => self::open('503 players.skin_unavailable'),
            'GET api/rank-images/{rankImage}' => self::open('404 ranks.image_not_found'),
            'GET api/ranks' => self::open('200'),
            'GET api/auth/me' => self::open('200'),
            'POST api/auth/register' => self::open('422 validation_failed'),
            'POST api/auth/register/verify' => self::open('422 validation_failed'),
            'POST api/auth/login' => self::open('422 validation_failed'),
            'POST api/auth/login/two-factor' => self::open('422 validation_failed'),
            'POST api/auth/password/forgot' => self::open('422 validation_failed'),
            'POST api/auth/password/forgot/verify' => self::open('422 validation_failed'),
            'POST api/auth/password/reset' => self::open('422 validation_failed'),

            // Any logged-in player.
            'POST api/auth/logout' => self::login('204'),
            'PUT api/auth/password' => self::login('422 validation_failed'),
            'POST api/auth/two-factor/setup' => self::login('200'),
            'POST api/auth/two-factor/enable' => self::login('422 validation_failed'),
            'POST api/auth/two-factor/disable' => self::login('422 validation_failed'),
            'GET api/me/stats' => self::login('200'),
            'GET api/me/friends' => self::login('200'),
            'GET api/me/ranks' => self::login('200'),
            'GET api/me/rune-log' => self::login('200'),
            'POST api/me/rune-transfers' => self::login('422 validation_failed'),
            'POST api/ranks/{rank}/purchase' => self::login('422 validation_failed'),
            'GET api/players' => self::login('422 validation_failed'),
            'GET api/players/{player}/stats' => self::login('200'),
            'GET api/players/{player}/friends' => self::login('200'),
            // Says whether the Google sign-in is live, so the LuckPerms node is enough for it.
            'GET api/management/me' => ['401 unauthenticated', self::FORBIDDEN, '200', '200', '401 unauthenticated'],
            'POST api/management/logout' => self::login('204'),

            // Full-page Google sign-in: refusals are redirects. The manager's own two answers: the
            // live grant goes straight to the tools, a callback without Google's state fails.
            'GET api/management/google/redirect' => ['302 /login', '302 /management?error=management.forbidden', '302 accounts.google.com', '302 /management', '302 /login'],
            'GET api/management/google/callback' => ['302 /login', '302 /management?error=management.forbidden', '302 /management?error=management.google_failed', '302 /management?error=management.google_failed', '302 /login'],

            // All three keys.
            'GET api/management/overview' => self::management('200'),
            'GET api/management/players' => self::management('200'),
            'GET api/management/players/{player}' => self::management('200'),
            'PUT api/management/players/{player}/email' => self::management('422 validation_failed'),
            'DELETE api/management/players/{player}/two-factor' => self::management('409 two_factor.not_enabled'),
            'POST api/management/players/{player}/runes' => self::management('422 validation_failed'),
            'GET api/management/actions' => self::management('200'),
            'GET api/management/ranks' => self::management('200'),
            'POST api/management/ranks' => self::management('422 validation_failed'),
            'GET api/management/ranks/{rank}' => self::management('200'),
            'PUT api/management/ranks/{rank}' => self::management('422 validation_failed'),
            'DELETE api/management/ranks/{rank}' => self::management('204'),
            'POST api/management/ranks/{rank}/gif' => self::management('422 validation_failed'),
            'DELETE api/management/ranks/{rank}/gif' => self::management('200'),
            'POST api/management/ranks/{rank}/prefix' => self::management('422 validation_failed'),
            'DELETE api/management/ranks/{rank}/prefix' => self::management('200'),
        ];
    }

    /** @return array<string, array{int}> */
    public static function actors(): array
    {
        return array_map(fn (int $column): array => [$column], array_flip(self::ACTORS));
    }

    #[DataProvider('actors')]
    public function test_every_route_answers_each_actor_as_written_down(int $column): void
    {
        Http::fake(['*' => Http::response('', 500)]);
        Account::factory()->create(['username' => 'celpont', 'display_name' => 'Celpont']);
        Rank::factory()->create(['group' => 'caster']);

        $answers = [];

        foreach (Route::getRoutes()->getRoutes() as $route) {
            foreach (array_diff($route->methods(), ['HEAD']) as $method) {
                $answers["{$method} {$route->uri()}"] = $this->answer(self::ACTORS[$column], $method, $route);
            }
        }

        $expected = array_map(fn (array $row): string => $row[$column], self::routes());
        ksort($expected);
        ksort($answers);

        $this->assertSame($expected, $answers);
    }

    /** One request of a freshly signed-in actor; whatever it changed is undone after it. */
    private function answer(string $actor, string $method, RegisteredRoute $route): string
    {
        DB::connection('mysql')->beginTransaction();
        DB::connection('global')->beginTransaction();
        Cache::flush();
        $this->signInAs($actor);

        $path = strtr($route->uri(), ['{player}' => 'Celpont', '{rankImage}' => str_repeat('a', 32).'.gif', '{rank}' => 'caster', '{path}' => 'titok.txt']);
        $response = $this->json($method, "/{$path}", [], self::FROM_WEBSITE);

        DB::connection('global')->rollBack();
        DB::connection('mysql')->rollBack();

        return rtrim($response->getStatusCode().' '.match (true) {
            $response->isRedirect() => $this->target((string) $response->headers->get('Location')),
            $route->named('storage.*') || str_starts_with($route->uri(), 'docs/') => '',
            $response->getStatusCode() >= 400 => $response->json('code'),
            default => '',
        });
    }

    /** Where a redirect goes: a page of the website, or another host. */
    private function target(string $location): string
    {
        return str_starts_with($location, config('management.frontend_url'))
            ? substr($location, strlen(config('management.frontend_url')))
            : (string) parse_url($location, PHP_URL_HOST);
    }

    private function signInAs(string $actor): void
    {
        $this->app['auth']->forgetGuards();
        $this->app['session']->driver()->flush();
        $this->defaultCookies = [];

        if ($actor === 'guest') {
            return;
        }

        $account = Account::factory()->withPassword('titkos-jelszo')->create();

        match ($actor) {
            'player' => $this->logInOnWebsite($account),
            'manager without Google' => [$this->grantManagementPermission($account), $this->logInOnWebsite($account)],
            'manager' => $this->signInAsManager($account),
            'locked account' => [$this->signInAsManager($account), $this->blockAccount($account, ['locked' => true])],
        };
    }
}
