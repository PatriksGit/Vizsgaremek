<?php

namespace Tests\Feature\Notifications;

use App\Notifications\PasswordResetCodeNotification;
use App\Notifications\RegistrationCodeNotification;
use Illuminate\Support\Facades\Notification;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/** A mail has an HTML and a plain text part; the text part is what text-only mail programs show. */
class UnderscoreInTheMailedNameTest extends TestCase
{
    /** @return array<string, array{class-string}> */
    public static function mails(): array
    {
        return ['registration' => [RegistrationCodeNotification::class], 'reset' => [PasswordResetCodeNotification::class]];
    }

    /**
     * @param  class-string  $mail
     * @return array{string, string} the HTML and the text part as sent
     */
    private function parts(string $mail, string $name): array
    {
        Notification::route('mail', 'patrik@example.com')->notify(new $mail('012345', 15, $name));
        $sent = $this->app['mailer']->getSymfonyTransport()->messages()->last()->getOriginalMessage();

        return [(string) $sent->getHtmlBody(), (string) $sent->getTextBody()];
    }

    /** @param  class-string  $mail */
    #[DataProvider('mails')]
    public function test_both_parts_show_the_name_as_it_is(string $mail): void
    {
        [$html, $text] = $this->parts($mail, '_Steve_X_');
        $this->assertStringContainsString('_Steve_X_', $html);
        $this->assertStringContainsString('_Steve_X_', $text, 'the text part shows the name with backslashes');
    }

    /** @param  class-string  $mail */
    #[DataProvider('mails')]
    public function test_a_name_without_an_underscore_is_shown_too(string $mail): void
    {
        [$html, $text] = $this->parts($mail, 'SteveX');
        $this->assertStringContainsString('SteveX', $html);
        $this->assertStringContainsString('SteveX', $text);
    }
}
