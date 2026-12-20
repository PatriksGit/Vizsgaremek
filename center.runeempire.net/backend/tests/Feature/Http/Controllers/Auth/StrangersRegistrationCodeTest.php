<?php

namespace Tests\Feature\Http\Controllers\Auth;

use App\Models\Account;
use App\Notifications\RegistrationCodeNotification;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

/**
 * A player registers, the code runs out, and a stranger registers the same address meanwhile (with the
 * same name, free again): the stranger's code reaches the player's mailbox. Typed in the player's own
 * browser it must not create the stranger's account, whose password the stranger knows.
 */
class StrangersRegistrationCodeTest extends TestCase
{
    use LazilyRefreshDatabase;

    private const PLAYER = self::FROM_WEBSITE + ['X-Forwarded-For' => '198.51.100.7'];

    private const STRANGER = self::FROM_WEBSITE + ['X-Forwarded-For' => '203.0.113.1'];

    protected function setUp(): void
    {
        parent::setUp();
        Notification::fake();
    }

    /** @param array<string, string> $from */
    private function register(string $session, string $name, string $password, array $from, string $email = 'patrik@example.com'): string
    {
        $this->asBrowserWithSession($session)->postJson('/api/auth/register', [
            'display_name' => $name,
            'email' => $email,
            'password' => $password,
            'password_confirmation' => $password,
            'terms' => true,
            'age_confirmed' => true,
        ], $from)->assertAccepted();

        return $this->lastSessionId();
    }

    /** The newest code in the player's mailbox. */
    private function newestCode(): string
    {
        $codes = [];
        Notification::assertSentOnDemand(RegistrationCodeNotification::class, function (RegistrationCodeNotification $sent) use (&$codes): bool {
            $codes[] = $sent->code;

            return true;
        });

        return end($codes);
    }

    private function strangerLogsIn(): int
    {
        return $this->asBrowserWithSession('')->postJson('/api/auth/login', ['username' => 'PatrikT', 'password' => 'a-tamado-jelszava'], self::STRANGER)->getStatusCode();
    }

    public function test_the_strangers_code_is_refused_after_the_own_one_ran_out(): void
    {
        $player = $this->register('', 'PatrikT', 'a-jatekos-jelszava', self::PLAYER);
        $this->travel(16)->minutes();
        $this->register('', 'PatrikT', 'a-tamado-jelszava', self::STRANGER);

        $answer = $this->asBrowserWithSession($player)->postJson('/api/auth/register/verify', ['email' => 'patrik@example.com', 'code' => $this->newestCode()], self::PLAYER);

        $password = Account::query()->value('password_hash');
        $this->assertSame(
            [422, false, 422],
            [$answer->getStatusCode(), $password !== null && Hash::check('a-tamado-jelszava', $password), $this->strangerLogsIn()],
            'the player\'s browser created an account with the stranger\'s password',
        );
    }

    /** The stranger was there before the player's code ran out; anyone's later registration sweeps the player's row. */
    public function test_the_strangers_code_is_refused_after_someone_elses_registration(): void
    {
        $player = $this->register('', 'PatrikT', 'a-jatekos-jelszava', self::PLAYER);
        $this->travel(11)->minutes();
        $this->register('', 'PatrikT_', 'a-tamado-jelszava', self::STRANGER);
        $code = $this->newestCode();
        $this->travel(5)->minutes();
        $this->register('', 'Harmadik', 'a-harmadik-jelszava', ['X-Forwarded-For' => '192.0.2.9'] + self::FROM_WEBSITE, 'harmadik@example.com');

        $this->asBrowserWithSession($player)->postJson('/api/auth/register/verify', ['email' => 'patrik@example.com', 'code' => $code], self::PLAYER)->assertUnprocessable();

        $this->assertDatabaseCount('accounts', 0, 'global');
    }

    public function test_the_strangers_code_is_refused_while_the_own_one_lives(): void
    {
        $player = $this->register('', 'PatrikT', 'a-jatekos-jelszava', self::PLAYER);
        $this->travel(5)->minutes();
        $this->register('', 'PatrikT_', 'a-tamado-jelszava', self::STRANGER);

        $this->asBrowserWithSession($player)->postJson('/api/auth/register/verify', ['email' => 'patrik@example.com', 'code' => $this->newestCode()], self::PLAYER)->assertUnprocessable();

        $this->assertDatabaseCount('accounts', 0, 'global');
    }

    /** A second device of the player, refused by the cooldown, types the first one's code. */
    public function test_another_device_may_type_the_players_own_code(): void
    {
        $this->register('', 'PatrikT', 'a-jatekos-jelszava', self::PLAYER);
        $this->asBrowserWithSession('')->postJson('/api/auth/register', [
            'display_name' => 'PatrikT2',
            'email' => 'patrik@example.com',
            'password' => 'a-jatekos-jelszava',
            'password_confirmation' => 'a-jatekos-jelszava',
            'terms' => true,
            'age_confirmed' => true,
        ], self::PLAYER)->assertTooManyRequests();

        $this->asBrowserWithSession($this->lastSessionId())->postJson('/api/auth/register/verify', ['email' => 'patrik@example.com', 'code' => $this->newestCode()], self::PLAYER)->assertCreated();
    }
}
