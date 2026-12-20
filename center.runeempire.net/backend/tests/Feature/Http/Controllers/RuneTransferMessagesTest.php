<?php

namespace Tests\Feature\Http\Controllers;

use App\Models\Account;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use PHPUnit\Framework\Attributes\TestWith;
use Tests\TestCase;

/** The Hungarian texts of a rune transfer's fields: the limit and the field they name must be the transfer's own. */
class RuneTransferMessagesTest extends TestCase
{
    use LazilyRefreshDatabase;

    private function message(string $field, array $overrides): string
    {
        $this->actingAs(Account::factory()->create(['display_name' => 'Steve']));

        $message = $this->postJson('/api/me/rune-transfers', $overrides + [
            'recipient' => 'Alex', 'amount' => 500, 'transfer_id' => '3f0c1f5e-6a57-4b4c-9a5e-0d9f0e6f7a11',
        ], self::FROM_WEBSITE)->assertUnprocessable()->json('errors.'.$field.'.0');
        $this->assertNotEmpty($message, "no error for {$field}");

        return $message;
    }

    #[TestWith([1_000_000_001])]
    #[TestWith([0])]
    public function test_a_wrong_amount_does_not_name_the_staff_limit(int $amount): void
    {
        // Up to 1 000 000 000 runes can be sent (SendRunesRequest::MAX_AMOUNT).
        $message = str_replace("\u{a0}", ' ', $this->message('amount', ['amount' => $amount]));

        $this->assertStringNotContainsString('1 és 1 000 000 közötti', $message, 'The refusal names the staff rune change\'s limit.');
    }

    public function test_the_recipient_error_is_in_hungarian(): void
    {
        $this->assertStringNotContainsStringIgnoringCase('recipient', $this->message('recipient', ['recipient' => 'a b']));
    }

    /** 2 000 000 is over the limit the text names, yet it passes the validation: the next check (the recipient) answers. */
    public function test_an_amount_over_the_staff_limit_is_accepted(): void
    {
        $this->actingAs(Account::factory()->create(['display_name' => 'Steve']));

        $this->postJson('/api/me/rune-transfers', [
            'recipient' => 'Nobody', 'amount' => 2_000_000, 'transfer_id' => '3f0c1f5e-6a57-4b4c-9a5e-0d9f0e6f7a11',
        ], self::FROM_WEBSITE)->assertNotFound()->assertJsonPath('code', 'players.not_found');
    }
}
