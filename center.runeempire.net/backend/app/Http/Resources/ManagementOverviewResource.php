<?php

namespace App\Http\Resources;

use App\Models\ManagementAction;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Collection;

/**
 * The Management dashboard's numbers (Áttekintés), gathered by
 * ManagementOverviewController. A stat whose plugin database could not
 * be read is null.
 */
class ManagementOverviewResource extends JsonResource
{
    /**
     * @param  array{players: array{total: int, new_last_7_days: int, by_month: list<array{month: string, new: int, total: int}>}, countries: array{known: list<array{code: string, count: int}>, unknown: int, last_30_days: array{registrations: int, top: string|null}}, online: int, stats: array{active_last_30_days: int|null, playtime_seconds: int|null, bans_active: int|null, runes_total: int|null}, recent_actions: Collection<int, ManagementAction>}  $overview
     */
    public function __construct(private readonly array $overview)
    {
        parent::__construct($overview);
    }

    /**
     * recent_actions is the staff log's newest 5.
     *
     * @return array{players: array{total: int, new_last_7_days: int, by_month: list<array{month: string, new: int, total: int}>}, countries: array{known: list<array{code: string, count: int}>, unknown: int, last_30_days: array{registrations: int, top: string|null}}, online: int, stats: array{active_last_30_days: int|null, playtime_seconds: int|null, bans_active: int|null, runes_total: int|null}, recent_actions: AnonymousResourceCollection<int, ManagementActionResource>}
     */
    public function toArray(Request $request): array
    {
        return [
            /** @var array{total: int, new_last_7_days: int, by_month: list<array{month: string, new: int, total: int}>} */
            'players' => $this->overview['players'],
            /** @var array{known: list<array{code: string, count: int}>, unknown: int, last_30_days: array{registrations: int, top: string|null}} */
            'countries' => $this->overview['countries'],
            'online' => $this->overview['online'],
            /** @var array{active_last_30_days: int|null, playtime_seconds: int|null, bans_active: int|null, runes_total: int|null} */
            'stats' => $this->overview['stats'],
            'recent_actions' => ManagementActionResource::collection($this->overview['recent_actions']),
        ];
    }
}
