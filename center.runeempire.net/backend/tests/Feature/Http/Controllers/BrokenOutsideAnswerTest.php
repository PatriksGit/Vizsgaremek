<?php

namespace Tests\Feature\Http\Controllers;

use App\Models\Account;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Http;
use PHPUnit\Framework\Attributes\DataProvider;
use Psr\Http\Message\RequestInterface;
use Tests\TestCase;

/**
 * Discord (or Mojang) starts an error answer (503) and the connection breaks before the body is whole.
 * Laravel throws RequestException for that, not ConnectionException: it must still be the promised 503,
 * and remembered. The bytes come from a real socket: only the address is redirected.
 */
class BrokenOutsideAnswerTest extends TestCase
{
    use LazilyRefreshDatabase;

    /** @var resource|null */
    private $server = null;

    private string $hits;

    /** A local server that answers every request with $status and a body shorter than its Content-Length. */
    private function outsideAnswers(int $status, bool $broken): void
    {
        $this->hits = (string) tempnam(sys_get_temp_dir(), 'outside-hits');
        $code = '$s=stream_socket_server("tcp://127.0.0.1:0");echo stream_socket_get_name($s,false),"\n";'
            .'while($c=stream_socket_accept($s,60)){while(($l=fgets($c))!==false&&trim($l)!==""){}'
            .'file_put_contents($argv[1],"x",FILE_APPEND);'
            .'fwrite($c,"HTTP/1.1 ".$argv[2]." X\r\nContent-Type: application/json\r\nContent-Length: ".$argv[3]."\r\nConnection: close\r\n\r\n{}");fclose($c);}';
        $this->server = proc_open([PHP_BINARY, '-r', $code, $this->hits, (string) $status, $broken ? '500' : '2'], [1 => ['pipe', 'w']], $pipes);
        $address = trim((string) fgets($pipes[1]));

        Http::globalRequestMiddleware(fn (RequestInterface $request): RequestInterface => $request
            ->withUri($request->getUri()->withScheme('http')->withHost('127.0.0.1')->withPort((int) substr((string) strrchr($address, ':'), 1))));
        config(['discord.guild_id' => '1512369732668362842']);
        Account::factory()->create(['display_name' => 'PatrikT']);
    }

    protected function tearDown(): void
    {
        if ($this->server !== null) {
            proc_terminate($this->server);
            proc_close($this->server);
            unlink($this->hits);
        }

        parent::tearDown();
    }

    /** @return array<string, array{string, string}> */
    public static function readers(): array
    {
        return [
            'the Discord widget' => ['/api/discord-widget', 'discord.unavailable'],
            'a skin' => ['/api/players/PatrikT/skin', 'players.skin_unavailable'],
        ];
    }

    #[DataProvider('readers')]
    public function test_an_answer_that_breaks_off_is_an_outage_and_is_remembered(string $path, string $code): void
    {
        $this->outsideAnswers(503, broken: true);

        $answers = [$this->getJson($path), $this->getJson($path), $this->getJson($path)];

        $this->assertSame([503, 503, 503], array_map(fn ($answer) => $answer->getStatusCode(), $answers));
        $answers[0]->assertJsonPath('code', $code);
        $this->assertSame(1, filesize($this->hits), 'the failure was remembered: the outside server was asked once');
    }

    #[DataProvider('readers')]
    public function test_a_whole_error_answer_is_an_outage_and_is_remembered(string $path, string $code): void
    {
        $this->outsideAnswers(503, broken: false);

        $answers = [$this->getJson($path), $this->getJson($path), $this->getJson($path)];

        $this->assertSame([503, 503, 503], array_map(fn ($answer) => $answer->getStatusCode(), $answers));
        $answers[0]->assertJsonPath('code', $code);
        $this->assertSame(1, filesize($this->hits));
    }
}
