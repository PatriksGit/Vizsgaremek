<?php

namespace App\Http\Controllers\Management;

use App\Actions\FindShopRanks;
use App\Http\Controllers\Controller;
use App\Http\Resources\ManagementRankResource;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class ManagementRanksController extends Controller
{
    /**
     * Every rank in the shop's order, with its LuckPerms weight, colours
     * and holders, for the staff's rank list.
     *
     * @return AnonymousResourceCollection<int, ManagementRankResource>
     */
    public function __invoke(FindShopRanks $findShopRanks): AnonymousResourceCollection
    {
        return ManagementRankResource::collection($findShopRanks->forManagement());
    }
}
