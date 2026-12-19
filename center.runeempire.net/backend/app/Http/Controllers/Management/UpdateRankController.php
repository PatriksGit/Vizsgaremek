<?php

namespace App\Http\Controllers\Management;

use App\Actions\FindShopRanks;
use App\Actions\UpdateRank;
use App\Http\Controllers\Controller;
use App\Http\Requests\UpdateRankRequest;
use App\Http\Resources\ManagementRankResource;
use App\Models\Account;
use App\Models\Rank;
use Dedoc\Scramble\Attributes\PathParameter;

class UpdateRankController extends Controller
{
    /**
     * Staff edit a rank's name, details, prices and season end (JSON; logged,
     * only the changed fields). Answers 200 with the rank as the editor shows
     * it. The group, order and images are not changed here.
     */
    #[PathParameter('rank', description: "The rank's LuckPerms group.", type: 'string', infer: false)]
    public function __invoke(UpdateRankRequest $request, Rank $rank, UpdateRank $updateRank, FindShopRanks $findShopRanks): ManagementRankResource
    {
        /** @var Account $manager */
        $manager = $request->user();

        /** @var array{name: string, details: string, prices: list<array{days: int|string|null, runes: int|string}>, color: string|null, season_ends_on: string|null} $data */
        $data = $request->validated();

        $updateRank->handle($manager, $request->attributes->get('manager_email'), $rank, $data);

        return new ManagementRankResource($findShopRanks->find($rank));
    }
}
