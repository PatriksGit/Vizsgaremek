<?php

namespace App\Http\Resources;

use App\Models\Rank;
use Illuminate\Http\Request;

/**
 * @mixin Rank
 */
class ManagementRankResource extends RankResource
{
    /**
     * The shop's rank plus what the staff's editor needs: the LuckPerms
     * weight and colour and how many accounts hold the group (each null when
     * LuckPerms cannot be read), the rank's own colour and season_ends_on, the
     * last day the rank sells as Y-m-d, which is what the form's date field
     * holds (so the browser does no zone arithmetic). No id, no sort_order.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            ...parent::toArray($request),
            'weight' => $this->weight,
            'own_color' => $this->color,
            'luckperms_color' => $this->luckperms_color,
            'holders' => $this->holders,
            'season_ends_on' => $this->seasonDay(),
        ];
    }
}
