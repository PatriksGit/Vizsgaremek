<?php

namespace Tests\Feature\Http\Controllers\Management;

use App\Models\Account;
use App\Models\ManagementAction;
use Illuminate\Foundation\Testing\LazilyRefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Support\SignsInToManagement;
use Tests\TestCase;

/**
 * GET /api/management/actions (2026-11-26): the staff log for the Napló tab,
 * newest first, 25 a page, by cursor.
 */
class ManagementActionsTest extends TestCase
{
    use LazilyRefreshDatabase, SignsInToManagement;

    private Account $manager;

    protected function setUp(): void
    {
        parent::setUp();

        $this->manager = Account::factory()->withPassword('titkos-jelszo')->create(['display_name' => 'Boss']);
    }

    /**
     * @return list<int> the ids, oldest first
     */
    private function rows(int $count): array
    {
        return ManagementAction::factory()->count($count)->create()->pluck('id')->all();
    }

    public function test_guard_applies(): void
    {
        $this->getJson('/api/management/actions', self::FROM_WEBSITE)->assertUnauthorized();
    }

    public function test_lists_newest_first_in_pages_of_25(): void
    {
        $ids = $this->rows(30);
        $this->signInAsManager($this->manager);

        $first = $this->getJson('/api/management/actions', self::FROM_WEBSITE)->assertOk()
            ->assertJsonCount(25, 'data')
            ->assertJsonPath('data.0.id', $ids[29])
            ->assertJsonStructure(['data' => [['id', 'action', 'manager' => ['name', 'email'], 'target' => ['name', 'type'], 'old_value', 'new_value', 'created_at']], 'meta' => ['next_cursor']]);
        $cursor = $first->json('meta.next_cursor');
        $this->assertIsString($cursor);

        $this->getJson('/api/management/actions?cursor='.$cursor, self::FROM_WEBSITE)->assertOk()
            ->assertJsonPath('data.*.id', array_reverse(array_slice($ids, 0, 5)))
            ->assertJsonPath('meta.next_cursor', null);
    }

    public function test_new_row_does_not_repeat_on_next_page(): void
    {
        $ids = $this->rows(30);
        $this->signInAsManager($this->manager);
        $cursor = $this->getJson('/api/management/actions', self::FROM_WEBSITE)->json('meta.next_cursor');

        $this->rows(1);

        $this->getJson('/api/management/actions?cursor='.$cursor, self::FROM_WEBSITE)->assertOk()
            ->assertJsonPath('data.*.id', array_reverse(array_slice($ids, 0, 5)));
    }

    /**
     * Review 2026-11-30, A2-5: an edited cursor without an integer id made
     * cursorPaginate throw (500); it is a 422 on the cursor now.
     */
    #[DataProvider('cursorsWithoutAnId')]
    public function test_a_cursor_without_an_integer_id_is_422(string $cursorJson): void
    {
        $this->rows(3);
        $this->signInAsManager($this->manager);

        $this->getJson('/api/management/actions?cursor='.$this->encodeCursor($cursorJson), self::FROM_WEBSITE)
            ->assertUnprocessable()->assertJsonValidationErrors(['cursor' => 'A lapozás hivatkozása érvénytelen.']);
    }

    /**
     * @return array<string, array{string}>
     */
    public static function cursorsWithoutAnId(): array
    {
        return [
            'no id' => ['{"_pointsToNextItems":true}'],
            'a null id' => ['{"id":null,"_pointsToNextItems":true}'],
        ];
    }

    public function test_a_cursor_past_the_last_row_is_an_empty_page(): void
    {
        $this->rows(3);
        $this->signInAsManager($this->manager);

        $this->getJson('/api/management/actions?cursor='.$this->encodeCursor('{"id":1000000,"_pointsToNextItems":true}'), self::FROM_WEBSITE)
            ->assertOk();
    }

    public function test_q_finds_the_player_the_manager_or_a_value(): void
    {
        $byPlayer = ManagementAction::factory()->create(['target_name' => 'Zoltan9', 'manager_name' => 'Boss', 'old_value' => null, 'new_value' => null])->id;
        $byManager = ManagementAction::factory()->create(['target_name' => 'Steve', 'manager_name' => 'Zolika', 'old_value' => null, 'new_value' => null])->id;
        $byValue = ManagementAction::factory()->create(['target_name' => 'Steve', 'manager_name' => 'Boss', 'old_value' => null, 'new_value' => 'x@zol.example'])->id;
        $byOldValue = ManagementAction::factory()->create(['target_name' => 'Steve', 'manager_name' => 'Boss', 'old_value' => 'y@zol.example', 'new_value' => null])->id;
        ManagementAction::factory()->create(['target_name' => 'Steve', 'manager_name' => 'Boss', 'old_value' => 'a@b.example', 'new_value' => 'c@d.example']);
        $this->signInAsManager($this->manager);

        $ids = $this->getJson('/api/management/actions?q=zol', self::FROM_WEBSITE)->assertOk()->json('data.*.id');

        $this->assertEqualsCanonicalizing([$byPlayer, $byManager, $byValue, $byOldValue], $ids);
    }

    public function test_percent_and_underscore_are_literal_in_the_search(): void
    {
        $literal = ManagementAction::factory()->create(['new_value' => 'a_b@example.com'])->id;
        ManagementAction::factory()->create(['new_value' => 'axb@example.com']);
        $this->signInAsManager($this->manager);

        $this->getJson('/api/management/actions?q=a_b', self::FROM_WEBSITE)->assertOk()->assertJsonPath('data.*.id', [$literal]);
        $this->getJson('/api/management/actions?q=%25%25', self::FROM_WEBSITE)->assertOk()->assertJsonCount(0, 'data');
    }

    public function test_kind_keeps_one_action(): void
    {
        $email = ManagementAction::factory()->create()->id;
        ManagementAction::factory()->create(['action' => ManagementAction::TWO_FACTOR_DISABLED]);
        $this->signInAsManager($this->manager);

        $this->getJson('/api/management/actions?kind=email_changed', self::FROM_WEBSITE)->assertOk()->assertJsonPath('data.*.id', [$email]);
    }

    public function test_an_unknown_kind_is_422(): void
    {
        $this->signInAsManager($this->manager);

        $this->getJson('/api/management/actions?kind=nope', self::FROM_WEBSITE)->assertUnprocessable()->assertJsonValidationErrors('kind');
    }

    public function test_a_one_letter_q_is_422(): void
    {
        $this->signInAsManager($this->manager);

        $this->getJson('/api/management/actions?q=a', self::FROM_WEBSITE)->assertUnprocessable()->assertJsonValidationErrors('q');
    }

    public function test_the_search_and_the_kind_combine(): void
    {
        $this->rows(1);
        ManagementAction::factory()->create(['action' => ManagementAction::TWO_FACTOR_DISABLED, 'old_value' => null, 'new_value' => 'needle@example.com']);
        $this->signInAsManager($this->manager);

        $this->getJson('/api/management/actions?q=needle&kind=email_changed', self::FROM_WEBSITE)->assertOk()->assertJsonCount(0, 'data');
    }

    public function test_player_keeps_that_accounts_rows_by_id(): void
    {
        $player = Account::factory()->create();
        $other = Account::factory()->create();
        $mine = ManagementAction::factory()->create(['target_account_id' => $player->id, 'target_name' => $player->display_name])->id;
        ManagementAction::factory()->create(['target_account_id' => $other->id, 'target_name' => 'Other']);
        ManagementAction::factory()->forRank($player->display_name)->create();
        $this->signInAsManager($this->manager);

        $this->getJson('/api/management/actions?player='.$player->display_name, self::FROM_WEBSITE)->assertOk()->assertJsonPath('data.*.id', [$mine]);
    }

    public function test_an_unknown_player_is_an_empty_page(): void
    {
        $this->rows(2);
        // A rank row has no target account: it must not stand for the unknown one.
        ManagementAction::factory()->forRank()->create();
        $this->signInAsManager($this->manager);

        $this->getJson('/api/management/actions?player=Nobody123', self::FROM_WEBSITE)->assertOk()->assertJsonCount(0, 'data');
    }

    public function test_the_next_page_keeps_the_filter(): void
    {
        $this->rows(30);
        ManagementAction::factory()->count(30)->create(['action' => ManagementAction::TWO_FACTOR_DISABLED]);
        $this->signInAsManager($this->manager);

        $first = $this->getJson('/api/management/actions?kind=email_changed', self::FROM_WEBSITE)->assertOk();
        $second = $this->getJson('/api/management/actions?kind=email_changed&cursor='.$first->json('meta.next_cursor'), self::FROM_WEBSITE)->assertOk();

        $ids = array_merge($first->json('data.*.id'), $second->json('data.*.id'));
        $this->assertCount(30, array_unique($ids));
        $this->assertSame(['email_changed'], array_values(array_unique(array_merge($first->json('data.*.action'), $second->json('data.*.action')))));
    }

    public function test_the_target_says_player_or_rank(): void
    {
        $player = ManagementAction::factory()->create()->id;
        $rank = ManagementAction::factory()->forRank()->create()->id;
        $this->signInAsManager($this->manager);

        $this->getJson('/api/management/actions', self::FROM_WEBSITE)->assertOk()
            ->assertJsonPath('data.0.id', $rank)->assertJsonPath('data.0.target.type', 'rank')
            ->assertJsonPath('data.1.id', $player)->assertJsonPath('data.1.target.type', 'player');
    }

    /**
     * A cursor as Laravel writes it: URL-safe Base64 of its JSON, without padding.
     */
    private function encodeCursor(string $json): string
    {
        return rtrim(strtr(base64_encode($json), '+/', '-_'), '=');
    }
}
