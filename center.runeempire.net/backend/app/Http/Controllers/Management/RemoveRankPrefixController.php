<?php

namespace App\Http\Controllers\Management;

use App\Actions\ChangeRankImage;
use App\Actions\FindShopRanks;
use App\Http\Controllers\Controller;
use App\Http\Resources\ManagementRankResource;
use App\Models\Account;
use App\Models\Rank;
use Dedoc\Scramble\Attributes\PathParameter;
use Illuminate\Http\Request;

class RemoveRankPrefixController extends Controller
{
    /**
     * Staff remove a rank's prefix image (logged; a rank without one writes
     * no row). Answers 200 with the rank, prefix_url null.
     */
    #[PathParameter('rank', description: "The rank's LuckPerms group.", type: 'string', infer: false)]
    public function __invoke(Request $request, Rank $rank, ChangeRankImage $changeRankImage, FindShopRanks $findShopRanks): ManagementRankResource
    {
        /** @var Account $manager */
        $manager = $request->user();

        $changeRankImage->handle($manager, $request->attributes->get('manager_email'), $rank, 'prefix_url', null);

        return new ManagementRankResource($findShopRanks->find($rank));
    }
}
