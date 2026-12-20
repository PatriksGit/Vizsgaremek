<?php

namespace Tests\Feature\Http\Controllers\Auth;

use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Notification;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * The wait a 429 names must be the one after which the request is accepted. With the shipped numbers
 * (20 an hour, 20 a day) the day's limit is always spent together with the hour's.
 */
class LongestWaitIsToldTest extends TestCase
{
    use LazilyRefreshDatabase;

    protected function setUp(): void
    {
        $_SERVER['CACHE_STORE'] = 'database';
        parent::setUp();
        $this->freezeSecond();
        Notification::fake();
    }

    protected function tearDown(): void
    {
        parent::tearDown();
        $_SERVER['CACHE_STORE'] = 'array';
    }

    /** @return array<string, array{string, array<string, string>}> */
    public static function routes(): array
    {
        return [
            'register' => ['/api/auth/register', ['username' => 'x']],
            'forgot' => ['/api/auth/password/forgot', ['email' => 'nincs@example.com']],
        ];
    }

    /** @param array<string, string> $body */
    #[DataProvider('routes')]
    public function test_the_wait_is_the_spent_day_limits(string $uri, array $body): void
    {
        for ($i = 0; $i < 20; $i++) {
            $this->postJson($uri, $body, self::FROM_WEBSITE)->assertUnprocessable();
            $this->travel(13)->seconds();
        }

        $refused = $this->postJson($uri, $body, self::FROM_WEBSITE)->assertTooManyRequests();
        $this->travel((int) $refused->headers->get('Retry-After') + 1)->seconds();

        $after = $this->postJson($uri, $body, self::FROM_WEBSITE);
        $this->assertSame(422, $after->status(), "told: {$refused->json('message')} -- after that wait: {$after->json('message')}");
    }

    /** @param array<string, string> $body */
    #[DataProvider('routes')]
    public function test_a_spent_minute_limit_tells_its_own_wait(string $uri, array $body): void
    {
        for ($i = 0; $i < 5; $i++) {
            $this->postJson($uri, $body, self::FROM_WEBSITE)->assertUnprocessable();
        }

        $refused = $this->postJson($uri, $body, self::FROM_WEBSITE)->assertTooManyRequests();
        $this->travel((int) $refused->headers->get('Retry-After') + 1)->seconds();
        $this->postJson($uri, $body, self::FROM_WEBSITE)->assertUnprocessable();
    }
}
