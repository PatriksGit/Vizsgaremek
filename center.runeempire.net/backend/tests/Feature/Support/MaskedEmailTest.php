<?php

namespace Tests\Feature\Support;

use App\Support\MaskedEmail;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * The players table shows an address only masked: the first two characters
 * of the local part, five dots, then the domain.
 */
class MaskedEmailTest extends TestCase
{
    /** @return array<string, array{string|null, string|null}> */
    public static function addresses(): array
    {
        return [
            'a long local part' => ['claudeteszt@example.com', 'cl•••••@example.com'],
            'a one-letter local part' => ['a@x.hu', 'a•••••@x.hu'],
            'no address' => [null, null],
            'no @ in it' => ['claudeteszt', '•••••'],
        ];
    }

    #[DataProvider('addresses')]
    public function test_masks_the_local_part(?string $email, ?string $masked): void
    {
        $this->assertSame($masked, MaskedEmail::of($email));
    }
}
