<?php

namespace App\Actions;

use App\Exceptions\Management\NotEnoughRunes as BalanceTooSmall;
use App\Exceptions\Management\RunesBusy;
use App\Exceptions\Ranks\AlreadyPermanent;
use App\Exceptions\Ranks\LuckPermsUnavailable;
use App\Exceptions\Ranks\NotEnoughRunes;
use App\Exceptions\Ranks\NotForSale;
use App\Exceptions\Ranks\PriceChanged;
use App\Exceptions\Ranks\PurchaseBusy;
use App\Exceptions\Ranks\PurchaseUnavailable;
use App\Models\Account;
use App\Models\Rank;
use App\Support\GameRedis;
use App\Support\PluginDatabase;
use App\Support\RunePointsWriter;
use Illuminate\Database\Connection;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Validation\ValidationException;
use PDOException;
use RuntimeException;

/**
 * Buying a rank with runes, under the RuneWeb plugin's README "Website
 * contract": ONE transaction on the `global` connection takes the runes (the
 * RunePoints contract) and puts an order into RuneWeb's queue. The plugin
 * gives the rank in game; the website never writes LuckPerms.
 *
 * The purchase id comes from the browser, one per opened purchase popup. It is
 * both the rune transaction's id and the order's `purchase_ref`, so a request
 * sent again (a lost answer, a double click) can never charge twice: it
 * answers the purchase that was made.
 */
class BuyRank
{
    /** The orders RuneWeb has not settled yet: the bought rank is still on its way. */
    public const array UNDELIVERED = ['pending', 'claimed', 'uncertain'];

    private const int SECONDS_A_DAY = 86400;

    public function __construct(
        private readonly CheckSellableGroup $checkSellableGroup,
        private readonly FindRank $findRank,
        private readonly RunePointsWriter $runePointsWriter,
        private readonly GameRedis $gameRedis,
    ) {}

    /**
     * @param  int|null  $days  null: for good
     * @param  int  $agreedPrice  the price the player saw and said yes to
     *
     * @throws NotForSale
     * @throws PriceChanged
     * @throws AlreadyPermanent
     * @throws NotEnoughRunes
     * @throws PurchaseBusy
     * @throws PurchaseUnavailable when a plugin database failed; the same purchase id may be sent again
     * @throws ValidationException when the purchase id belongs to something else
     */
    public function handle(Account $account, Rank $rank, ?int $days, int $agreedPrice, string $purchaseId): void
    {
        try {
            // Before every check: the purchase stands even if the price or the season changed since.
            if (! $this->alreadyBought($account, $rank, $days, $purchaseId)) {
                $this->buyOnce($account, $rank, $days, $agreedPrice, $purchaseId);
            }
        } catch (PDOException $exception) {
            // Not only a QueryException (its subclass): a connection lost at COMMIT or ROLLBACK throws the bare PDOException.
            report($exception);

            throw new PurchaseUnavailable($exception);
        }

        // Only after the commit. Also for a repeated request: the first one may have died before it got here.
        $this->gameRedis->runesChanged($account->uuid);
        $this->gameRedis->orderPlaced();
    }

    private function buyOnce(Account $account, Rank $rank, ?int $days, int $agreedPrice, string $purchaseId): void
    {
        try {
            $this->checkForSale($account, $rank, $days, $agreedPrice);
        } catch (NotForSale|PriceChanged|AlreadyPermanent $refusal) {
            // The same request may have gone through in parallel, just before the season ended or the price changed.
            if ($this->alreadyBought($account, $rank, $days, $purchaseId)) {
                return;
            }

            throw $refusal;
        }

        $this->buy($account, $rank, $days, $agreedPrice, $purchaseId);
    }

    private function checkForSale(Account $account, Rank $rank, ?int $days, int $agreedPrice): void
    {
        // A null $days finds the permanent price (Eloquent asks IS NULL).
        $price = $rank->prices()->where('days', $days)->first();
        if ($price === null || ($rank->season_ends_at !== null && now()->gte($rank->season_ends_at))) {
            throw new NotForSale;
        }
        if ($price->runes !== $agreedPrice) {
            throw new PriceChanged;
        }

        // The group was checked when the rank was created, but LuckPerms may have changed since: RuneWeb would fail an
        // order for a deleted group after it was paid, and a group that gives staff power must never be sold.
        try {
            $this->checkSellableGroup->handle($rank->group);
        } catch (LuckPermsUnavailable $exception) {
            throw new PurchaseUnavailable($exception);
        } catch (ValidationException $exception) {
            // Wrapped: Laravel never reports a ValidationException itself, and staff have to learn that the rank cannot be bought.
            report(new RuntimeException("The rank [{$rank->group}] is on sale, but its LuckPerms group may not be sold: {$exception->getMessage()}", previous: $exception));

            throw new NotForSale;
        }

        $this->refuseIfPermanent($account, $rank);
    }

    /**
     * The order is asked about before LuckPerms: the game writes LuckPerms first and then closes the order, so one given
     * between the two questions is still found by the second.
     */
    private function refuseIfPermanent(Account $account, Rank $rank): void
    {
        $onItsWay = PluginDatabase::table('runeweb', 'orders')
            ->where('player_uuid', $account->uuid)
            ->where('type', 'rank')
            ->where('item', $rank->group)
            ->whereNull('duration_seconds')
            ->whereIn('status', self::UNDELIVERED)
            ->exists();
        if ($onItsWay) {
            throw new AlreadyPermanent(onItsWay: true);
        }

        $held = $this->findRank->groupsFor([$account->uuid])[$account->uuid];
        if (array_key_exists($rank->group, $held) && $held[$rank->group] === null) {
            throw new AlreadyPermanent;
        }
    }

    private function buy(Account $account, Rank $rank, ?int $days, int $price, string $purchaseId): void
    {
        try {
            $this->runePointsWriter->purchase($account->uuid, $price, $account->display_name, $purchaseId, function (Connection $db) use ($account, $rank, $days, $price, $purchaseId): void {
                // Asked again now that the debit holds the player's balance row: of two purchases at once (two tabs, two
                // ids) the second one waited for the first one's commit, and here it sees its order.
                $this->refuseIfPermanent($account, $rank);

                // The other columns keep their defaults (the contract): created_at is UTC, status is `pending`.
                $db->table(config('database.plugins.runeweb').'.orders')->insert([
                    'purchase_ref' => $purchaseId,
                    'line' => 1,
                    'server' => 'global',
                    'type' => 'rank',
                    'item' => $rank->group,
                    'duration_seconds' => self::seconds($days),
                    'player_uuid' => $account->uuid,
                    'player_name' => $account->display_name,
                    'buyer_uuid' => null,
                    'price' => $price,
                    'currency' => 'rune',
                ]);
            });
        } catch (UniqueConstraintViolationException|BalanceTooSmall|RunesBusy|AlreadyPermanent $exception) {
            // The same request may have gone through in parallel (a double click): it then took the id, and maybe the
            // runes this one misses. This one changed nothing.
            if ($this->alreadyBought($account, $rank, $days, $purchaseId)) {
                return;
            }

            throw match (true) {
                $exception instanceof BalanceTooSmall => new NotEnoughRunes,
                $exception instanceof RunesBusy => new PurchaseBusy($exception),
                $exception instanceof AlreadyPermanent => $exception,
                // The id is some other rune transaction's (a game server's, say).
                default => self::idTaken(),
            };
        }
    }

    /**
     * Whether this very purchase was made already.
     *
     * @throws ValidationException when the id is another purchase's
     */
    private function alreadyBought(Account $account, Rank $rank, ?int $days, string $purchaseId): bool
    {
        $order = PluginDatabase::table('runeweb', 'orders')->where('purchase_ref', $purchaseId)->first(['player_uuid', 'item', 'duration_seconds']);

        if ($order === null) {
            return false;
        }
        $seconds = $order->duration_seconds === null ? null : (int) $order->duration_seconds;
        if ($order->player_uuid !== $account->uuid || $order->item !== $rank->group || $seconds !== self::seconds($days)) {
            throw self::idTaken();
        }

        return true;
    }

    /** A duration as RuneWeb's orders hold it: NULL is for good (never 0: the plugin refuses that). */
    private static function seconds(?int $days): ?int
    {
        return $days === null ? null : $days * self::SECONDS_A_DAY;
    }

    private static function idTaken(): ValidationException
    {
        return ValidationException::withMessages(['purchase_id' => 'Ez a vásárlás már nem folytatható. Zárd be az ablakot, és kezdd újra.']);
    }
}
