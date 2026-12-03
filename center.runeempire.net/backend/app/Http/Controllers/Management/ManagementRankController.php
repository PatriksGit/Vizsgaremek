<?php

namespace App\Http\Controllers\Management;

use App\Actions\FindShopRanks;
use App\Http\Controllers\Controller;
use App\Http\Resources\ManagementRankResource;
use App\Models\Rank;
use Dedoc\Scramble\Attributes\PathParameter;

class ManagementRankController extends Controller
{
    /**
     * One rank for the staff's edit page, with its LuckPerms weight and the
     * last day it sells.
     */
    #[PathParameter('rank', description: "The rank's LuckPerms group.", type: 'string', infer: false)]
    public function __invoke(Rank $rank, FindShopRanks $findShopRanks): ManagementRankResource
    {
        return new ManagementRankResource($findShopRanks->find($rank));
    }
}
