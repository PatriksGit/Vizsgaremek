<?php

namespace Tests\Feature\Bootstrap;

use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Http;
use Sentry\Event;
use Sentry\State\HubInterface;
use Sentry\Transport\Result;
use Sentry\Transport\ResultStatus;
use Sentry\Transport\TransportInterface;
use Tests\TestCase;

/**
 * Tracing is on in production (launch.md: SENTRY_TRACES_SAMPLE_RATE=0.1). The share of the requests that is
 * traced is ours to choose: a visitor's own sentry-trace header must not decide it. The rate here is tiny, so that
 * a request the server itself picks is out of the question.
 */
class VisitorCannotSwitchOnTracingTest extends TestCase
{
    use LazilyRefreshDatabase;

    private const ENV = ['SENTRY_LARAVEL_DSN' => 'https://public@o4509.ingest.de.sentry.io/1', 'SENTRY_TRACES_SAMPLE_RATE' => '0.0000001'];

    /** @var array<string, array{mixed, mixed, string|false}> */
    private array $saved = [];

    /** @var list<Event> */
    private array $sent = [];

    protected function setUp(): void
    {
        foreach (self::ENV as $key => $value) {
            $this->saved[$key] = [$_SERVER[$key] ?? null, $_ENV[$key] ?? null, getenv($key)];
            $_SERVER[$key] = $_ENV[$key] = $value;
            putenv("{$key}={$value}");
        }

        parent::setUp();

        $sent = &$this->sent;
        config(['sentry.transport' => new class($sent) implements TransportInterface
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
        }]);
        $this->app->forgetInstance(HubInterface::class);
        $this->app->make(HubInterface::class);
        Http::preventStrayRequests();
    }

    protected function tearDown(): void
    {
        parent::tearDown();

        foreach ($this->saved as $key => [$server, $env, $put]) {
            unset($_SERVER[$key], $_ENV[$key]);
            if ($server !== null) {
                $_SERVER[$key] = $server;
            }
            if ($env !== null) {
                $_ENV[$key] = $env;
            }
            putenv($put === false ? $key : "{$key}={$put}");
        }
    }

    /** @param array<string, string> $headers */
    private function tracesSentFor(array $headers): int
    {
        // One request, like one PHP-FPM request: the SDK finishes one trace per application.
        $this->getJson('/api/discord-widget', $headers)->assertServiceUnavailable();

        return count(array_filter($this->sent, fn (Event $event): bool => $event->getTransaction() !== null));
    }

    public function test_a_visitors_header_does_not_make_its_request_traced(): void
    {
        $this->assertSame(0, $this->tracesSentFor([
            'sentry-trace' => str_repeat('a', 32).'-'.str_repeat('b', 16).'-1',
        ]), 'traces sent to Sentry for one request of a visitor');
    }

    public function test_the_baggage_header_does_not_either(): void
    {
        $this->assertSame(0, $this->tracesSentFor([
            'sentry-trace' => str_repeat('a', 32).'-'.str_repeat('b', 16),
            'baggage' => 'sentry-trace_id='.str_repeat('a', 32).',sentry-sample_rate=1,sentry-sample_rand=0.000000',
        ]), 'traces sent to Sentry for one request of a visitor');
    }

    public function test_a_plain_visitor_is_traced_at_our_rate(): void
    {
        $this->assertSame(0, $this->tracesSentFor([]));
    }
}
