<?php

namespace Tests\Feature\Bootstrap;

use Illuminate\Contracts\Notifications\Dispatcher;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Mockery\MockInterface;
use Sentry\Event;
use Sentry\SentrySdk;
use Sentry\Serializer\PayloadSerializer;
use Sentry\State\HubInterface;
use Sentry\Transport\Result;
use Sentry\Transport\ResultStatus;
use Sentry\Transport\TransportInterface;
use Symfony\Component\Mailer\Exception\TransportException;
use Tests\TestCase;

/**
 * What config/sentry.php lets out: a reported error during a registration (its code mail fails),
 * sent through the tunnel with a query string, a cookie and Cloudflare's headers, serialized
 * exactly as the SDK would put it on the wire.
 */
class SentryPrivacyTest extends TestCase
{
    use LazilyRefreshDatabase;

    private const DSN = 'https://public@example.invalid/1';

    // The values the event must not carry. Kept up here: the event's stack frames carry the
    // source lines around each frame of this test, which must not hold them literally.
    private const EMAIL = 'patrik@example.com';

    private const PASSWORD = 'titkos-jelszo';

    private const SEARCHED = 'victim.player';

    private const VISITOR_IP = '203.0.113.7';

    private const COOKIE_VALUE = 'session-cookie-value';

    private const XSRF_VALUE = 'xsrf-token-value';

    /** @var array{0: mixed, 1: mixed, 2: string|false} */
    private array $savedDsn;

    /** @var list<Event> */
    private array $sent = [];

    protected function setUp(): void
    {
        // A DSN while the app boots (phpunit.xml forces "null"), so Sentry is wired as in production.
        $this->savedDsn = [$_SERVER['SENTRY_LARAVEL_DSN'] ?? null, $_ENV['SENTRY_LARAVEL_DSN'] ?? null, getenv('SENTRY_LARAVEL_DSN')];
        $_SERVER['SENTRY_LARAVEL_DSN'] = $_ENV['SENTRY_LARAVEL_DSN'] = self::DSN;
        putenv('SENTRY_LARAVEL_DSN='.self::DSN);

        parent::setUp();

        $sent = &$this->sent;
        $transport = new class($sent) implements TransportInterface
        {
            /** @param list<Event> $sent */
            public function __construct(private array &$sent) {}

            public function send(Event $event): Result
            {
                $this->sent[] = $event;

                return new Result(ResultStatus::success(), $event);
            }

            public function close(?int $timeout = null): Result
            {
                return new Result(ResultStatus::success());
            }
        };

        // Only the network is replaced: the client is the one config/sentry.php builds.
        config(['sentry.transport' => $transport]);
        $this->app->forgetInstance(HubInterface::class);
        $this->app->make(HubInterface::class);
    }

    protected function tearDown(): void
    {
        parent::tearDown();

        [$server, $env, $put] = $this->savedDsn;
        $_SERVER['SENTRY_LARAVEL_DSN'] = $server;
        $_ENV['SENTRY_LARAVEL_DSN'] = $env;
        putenv($put === false ? 'SENTRY_LARAVEL_DSN' : 'SENTRY_LARAVEL_DSN='.$put);
    }

    public function test_a_report_carries_no_body_address_password_ip_cookie_or_query(): void
    {
        $this->mock(Dispatcher::class, fn (MockInterface $mock) => $mock->shouldReceive('send')->andThrow(new TransportException('SMTP down')));

        $this->withUnencryptedCookie(config('session.cookie'), self::COOKIE_VALUE)
            ->postJson('/api/auth/register?utm='.urlencode(self::SEARCHED), [
                'display_name' => 'PatrikT',
                'email' => self::EMAIL,
                'password' => self::PASSWORD,
                'password_confirmation' => self::PASSWORD,
                'terms' => true,
                'age_confirmed' => true,
            ], self::FROM_WEBSITE + [
                'X-Forwarded-For' => self::VISITOR_IP,
                'CF-Connecting-IP' => self::VISITOR_IP,
                'True-Client-IP' => self::VISITOR_IP,
                'Referer' => 'http://localhost:5173/register?email='.self::EMAIL,
                'X-XSRF-TOKEN' => self::XSRF_VALUE,
            ])
            ->assertServiceUnavailable();

        $this->assertNotEmpty($this->sent, 'the failed mail was reported');

        $serializer = new PayloadSerializer(SentrySdk::getCurrentHub()->getClient()->getOptions());

        foreach ($this->sent as $event) {
            $payload = $serializer->serialize($event);

            foreach ([self::PASSWORD, self::EMAIL, self::SEARCHED, self::VISITOR_IP, self::COOKIE_VALUE, self::XSRF_VALUE] as $secret) {
                $this->assertStringNotContainsString($secret, $payload, "'{$secret}' was in the event");
            }

            $request = $event->getRequest();
            foreach (['data', 'cookies', 'query_string', 'env'] as $key) {
                $this->assertArrayNotHasKey($key, $request, "the event carried request.{$key}");
            }
            $this->assertNull($event->getUser(), 'the event carried a user');
            $this->assertSame('http://localhost:8000/api/auth/register', $request['url'] ?? null, 'the event still names the request, without its query');
            $this->assertStringContainsString('SMTP down', $payload, 'the event still carries the error');
        }
    }
}
