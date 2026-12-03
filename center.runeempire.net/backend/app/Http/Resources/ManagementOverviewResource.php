<?php

namespace App\Http\Resources;

use App\Models\ManagementAction;
use App\Models\Rank;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Collection;

/**
 * The Management dashboard's numbers (Áttekintés), gathered by
 * ManagementOverviewController. A LuckPerms part that could not be read is
 * empty: the holder counts null, the managers without 2FA an empty list.
 */
class ManagementOverviewResource extends JsonResource
{
    /**
     * @param  array{players: array{total: int, new_last_7_days: int}, online: int, ranks: Collection<int, Rank>, holders_total: int|null, managers_without_two_factor: list<string>, recent_actions: Collection<int, ManagementAction>}  $overview
     */
    public function __construct(private readonly array $overview)
    {
        parent::__construct($overview);
    }

    /**
     * ranks.items is the shop's order; each rank's color is its own colour,
     * else its LuckPerms group's. recent_actions is the staff log's newest 5.
     *
     * @return array{players: array{total: int, new_last_7_days: int}, online: int, ranks: array{in_shop: int, holders_total: int|null, items: list<array{group: string, name: string, color: string|null, holders: int|null}>}, managers_without_two_factor: list<string>, recent_actions: AnonymousResourceCollection<int, ManagementActionResource>}
     */
    public function toArray(Request $request): array
    {
        $ranks = $this->overview['ranks'];

        return [
            'players' => $this->overview['players'],
            'online' => $this->overview['online'],
            'ranks' => [
                /** @var int */
                'in_shop' => $ranks->count(),
                'holders_total' => $this->overview['holders_total'],
                /** @var list<array{group: string, name: string, color: string|null, holders: int|null}> */
                'items' => $ranks->map(fn (Rank $rank): array => [
                    'group' => $rank->group,
                    'name' => $rank->name,
                    'color' => $rank->shown_color,
                    'holders' => $rank->holders,
                ])->values()->all(),
            ],
            /** @var list<string> */
            'managers_without_two_factor' => $this->overview['managers_without_two_factor'],
            'recent_actions' => ManagementActionResource::collection($this->overview['recent_actions']),
        ];
    }
}
