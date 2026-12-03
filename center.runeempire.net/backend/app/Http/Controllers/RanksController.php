<?php

namespace App\Http\Controllers;

use App\Actions\FindShopRanks;
use App\Http\Resources\RankResource;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class RanksController extends Controller
{
    /**
     * The ranks the shop sells, each with its in-game colour, in the shop's
     * order (see FindShopRanks). Public: nothing in it is secret, and a later
     * home page may show it too.
     */
    public function __invoke(FindShopRanks $findShopRanks): AnonymousResourceCollection
    {
        return RankResource::collection($findShopRanks->handle());
    }
}
