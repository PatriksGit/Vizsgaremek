<?php

namespace App\Actions;

use App\Models\Account;
use App\Models\Rank;
use App\Support\PluginDatabase;
use App\Support\RunePointsWriter;
use Carbon\CarbonImmutable;
use Illuminate\Pagination\Cursor;
use Illuminate\Support\Collection;

class FindRuneLog
{
    /** How many rows one page holds. */
    public const int PER_PAGE = 20;

    /**
     * RunePoints' `transactions.kind` (its README "Database", and the
     * website's own) to the Napló's. A TAKE depends on who took it (kindOf).
     */
    private const array KINDS = [
        'GIVE' => 'credit',
        RunePointsWriter::KIND_CREDIT => 'credit',
        'TAKE' => 'debit',
        RunePointsWriter::KIND_DEBIT => 'debit',
        RunePointsWriter::KIND_RANK => 'rank',
        RunePointsWriter::KIND_SENT => 'sent',
        RunePointsWriter::KIND_RECEIVED => 'received',
        'SET' => 'set',
    ];

    /**
     * Actors RunePoints writes that are no players (its README "Database": the console, RCON, a plugin or an unknown
     * one), lower case. Each is a valid player name too, so an account of that name must not appear in their place.
     * A new plugin that takes or gives runes goes here.
     */
    private const array NOT_PLAYERS = ['console', 'rcon', 'api', 'axauctions'];

    /** `amount` is always written without a sign: the kind says which way it went. */
    private const array SIGNS = ['credit' => 1, 'received' => 1, 'debit' => -1, 'purchase' => -1, 'rank' => -1, 'sent' => -1];

    /**
     * A page of the player's rune history, newest first, in game and on the
     * website alike: RunePoints' own `transactions`, which keep the balance
     * after every change.
     *
     * `amount` is signed, and null (with `balance_before`) where RunePoints
     * does not keep the change: a SET row holds only the new balance. `by` is
     * the player who gave or took the runes, when it was one, and the other player
     * of a payment made on the website (the game does not write down who it
     * was). `rank` is the rank a `rank` row paid for, read from RuneWeb's order; null when that
     * cannot be read.
     *
     * @return array{data: list<array{id: string, kind: string, amount: int|null, balance_before: int|null, balance_after: int, by: string|null, rank: array{group: string, name: string, days: int|null, status: string}|null, at: string}>, next_cursor: string|null}
     */
    public function handle(Account $account, ?Cursor $cursor): array
    {
        // The id only orders rows of the same millisecond, so a page never repeats or skips one.
        $page = PluginDatabase::table('runepoints', 'transactions')
            ->where('uuid', $account->uuid)
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->cursorPaginate(self::PER_PAGE, ['id', 'kind', 'amount', 'balance_after', 'actor', 'source', 'created_at'], 'cursor', $cursor);

        $rows = collect($page->items());
        $names = $this->playerNames($rows);
        $ranks = $this->boughtRanks($rows);
        $recipients = $this->recipients($rows);

        $data = [];
        foreach ($rows as $row) {
            $actor = Account::usernameFor($row->actor);
            // The website always writes a real account's name.
            $by = $row->source !== RunePointsWriter::SOURCE && in_array($actor, self::NOT_PLAYERS, true) ? null : ($names[$actor] ?? null);
            $kind = $this->kindOf($row->kind, $by);
            $sign = self::SIGNS[$kind] ?? null;
            $after = (int) $row->balance_after;

            $data[] = [
                'id' => (string) $row->id,
                'kind' => $kind,
                'amount' => $sign === null ? null : $sign * (int) $row->amount,
                'balance_before' => $sign === null ? null : $after - $sign * (int) $row->amount,
                'balance_after' => $after,
                'by' => match ($kind) {
                    'credit', 'debit', 'set' => $by,
                    'sent' => $recipients[$row->id] ?? null,
                    // In game a payment's actor is the plugin that made it.
                    'received' => $row->source === RunePointsWriter::SOURCE ? $by : null,
                    default => null,
                },
                'rank' => $ranks[$row->id] ?? null,
                'at' => CarbonImmutable::parse($row->created_at, 'UTC')->toIso8601ZuluString(),
            ];
        }

        return ['data' => $data, 'next_cursor' => $page->nextCursor()?->encode()];
    }

    /** What a shop in game takes is written by the console or a plugin, what staff take by a player. */
    private function kindOf(string $kind, ?string $by): string
    {
        return $kind === 'TAKE' && $by === null ? 'purchase' : (self::KINDS[$kind] ?? 'other');
    }

    /**
     * The actors that are players (not CONSOLE or a plugin).
     *
     * @param  Collection<int, object>  $rows
     * @return array<string, string> username => display name
     */
    private function playerNames(Collection $rows): array
    {
        $usernames = $rows->pluck('actor')
            // The username column is ascii: a name outside the pattern cannot be an account's.
            ->filter(fn (string $actor): bool => preg_match('/\A[A-Za-z0-9_]{3,16}\z/', $actor) === 1)
            ->map(fn (string $actor): string => Account::usernameFor($actor))->unique()->values();

        /** @var array<string, string> */
        return $usernames->isEmpty() ? [] : Account::query()->whereIn('username', $usernames)->pluck('display_name', 'username')->all();
    }

    /**
     * Who got the runes of each payment sent on the website, by the sent row's id.
     *
     * @param  Collection<int, object>  $rows
     * @return array<string, string>
     */
    private function recipients(Collection $rows): array
    {
        $sentIds = [];
        foreach ($rows->where('kind', RunePointsWriter::KIND_SENT)->where('source', RunePointsWriter::SOURCE) as $row) {
            $sentIds[RunePointsWriter::receivedId($row->id)] = (string) $row->id;
        }
        if ($sentIds === []) {
            return [];
        }

        $uuids = PluginDatabase::table('runepoints', 'transactions')->whereIn('id', array_keys($sentIds))->pluck('uuid', 'id');
        $names = Account::query()->whereIn('uuid', $uuids->unique()->values())->pluck('display_name', 'uuid');

        $recipients = [];
        foreach ($uuids as $receivedId => $uuid) {
            if (isset($names[$uuid])) {
                $recipients[$sentIds[$receivedId]] = (string) $names[$uuid];
            }
        }

        return $recipients;
    }

    /**
     * What each `rank` row paid for, by the row's id (the order's
     * `purchase_ref`). `status`: pending, delivered or failed.
     *
     * @param  Collection<int, object>  $rows
     * @return array<string, array{group: string, name: string, days: int|null, status: string}>
     */
    private function boughtRanks(Collection $rows): array
    {
        $ids = $rows->where('kind', RunePointsWriter::KIND_RANK)->pluck('id')->values();
        if ($ids->isEmpty()) {
            return [];
        }

        $orders = rescue(fn (): Collection => PluginDatabase::table('runeweb', 'orders')
            ->whereIn('purchase_ref', $ids)
            ->get(['purchase_ref', 'item', 'duration_seconds', 'status']), collect(), report: true);
        $names = Rank::query()->whereIn('group', $orders->pluck('item')->unique())->pluck('name', 'group');

        $ranks = [];
        foreach ($orders as $order) {
            $ranks[(string) $order->purchase_ref] = [
                'group' => (string) $order->item,
                // A rank taken out of the shop keeps its group's name.
                'name' => $names[$order->item] ?? ucfirst($order->item),
                'days' => $order->duration_seconds === null ? null : intdiv((int) $order->duration_seconds, 86400),
                'status' => in_array($order->status, ['delivered', 'failed'], true) ? $order->status : 'pending',
            ];
        }

        return $ranks;
    }
}
