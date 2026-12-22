<?php

namespace App\Support;

use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

class PluginDatabase
{
    /**
     * A table of a game plugin's database (config database.plugins), read
     * through the global connection with the database name in front, so one
     * request reads every plugin over one connection.
     */
    public static function table(string $plugin, string $table): Builder
    {
        return DB::connection('global')->table(config("database.plugins.{$plugin}").'.'.$table);
    }

    /**
     * Only the LuckPerms nodes that hold everywhere now: given (value 1), on
     * every server and world, in no other context (gamemode=..., a second
     * server: a node bound to one applies only there), not run out.
     *
     * @param  string  $of  the node table's alias with its dot, in a query that joins
     */
    public static function liveNodes(Builder $query, string $of = ''): Builder
    {
        return $query
            ->where("{$of}value", 1)
            ->where("{$of}server", 'global')
            ->where("{$of}world", 'global')
            ->where("{$of}contexts", '{}')
            ->where(fn (Builder $expiry) => $expiry->where("{$of}expiry", 0)->orWhere("{$of}expiry", '>', now()->getTimestamp()));
    }
}
