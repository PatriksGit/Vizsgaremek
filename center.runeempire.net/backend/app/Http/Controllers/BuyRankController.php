<?php

namespace App\Http\Controllers;

use App\Actions\BuyRank;
use App\Http\Requests\BuyRankRequest;
use App\Models\Account;
use App\Models\Rank;
use Dedoc\Scramble\Attributes\PathParameter;
use Illuminate\Http\JsonResponse;

class BuyRankController extends Controller
{
    /**
     * Buy a rank with the logged-in player's runes. The runes are taken at
     * once; the rank arrives in game a moment later (the RuneWeb plugin), so
     * GET /api/me/ranks shows it as `pending` until then. The same
     * `purchase_id` sent again answers the same purchase, unless staff have
     * deleted the rank since: then 404, though the purchase stands.
     */
    #[PathParameter('rank', description: 'The rank\'s LuckPerms group.', type: 'string', infer: false)]
    public function __invoke(BuyRankRequest $request, Rank $rank, BuyRank $buyRank): JsonResponse
    {
        /** @var Account $account */
        $account = $request->user();
        $days = $request->days();

        $buyRank->handle($account, $rank, $days, $request->integer('price'), $request->purchaseId());

        return response()->json(['data' => ['group' => $rank->group, 'name' => $rank->name, 'days' => $days]], 201);
    }
}
