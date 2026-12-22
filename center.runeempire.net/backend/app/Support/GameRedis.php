<?php

namespace App\Support;

use Illuminate\Support\Facades\Redis;

/**
 * Messages from the website to the game servers over Redis pub/sub, on the
 * prefix-less `game` connection (config/database.php: the default connection's
 * prefix would be put in front of the channel name, and the plugins listen on
 * the bare one).
 *
 * A failed publish is reported and swallowed: the database write that came
 * before it already happened, and the game catches up on its own (RunePoints
 * reloads a balance from its database).
 */
class GameRedis
{
    /** RunePoints' feed: the message is the player's uuid alone. */
    private const RUNES_CHANGED = 'runepoints:changed';

    /** RuneWeb's wake-up for a new row in its `orders` table. */
    private const ORDERS = 'runeweb:orders';

    /** Tell the game servers that a player's rune balance changed in the database. */
    public function runesChanged(string $uuid): void
    {
        $this->publish(self::RUNES_CHANGED, $uuid);
    }

    /** Wake RuneWeb up: an order waits in its queue. The payload is ignored (Redis needs one). */
    public function orderPlaced(): void
    {
        $this->publish(self::ORDERS, '1');
    }

    private function publish(string $channel, string $message): void
    {
        rescue(fn () => $this->send($channel, $message), report: true);
    }

    protected function send(string $channel, string $message): void
    {
        Redis::connection('game')->publish($channel, $message);
    }
}
