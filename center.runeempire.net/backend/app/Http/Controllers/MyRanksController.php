<?php

namespace App\Http\Controllers;

use App\Actions\FindMyShopRanks;
use App\Models\Account;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class MyRanksController extends Controller
{
    /**
     * The shop's ranks the logged-in player holds or waits for
     * (FindMyShopRanks).
     */
    public function __invoke(Request $request, FindMyShopRanks $findMyShopRanks): JsonResponse
    {
        /** @var Account $account */
        $account = $request->user();

        return response()->json(['data' => $findMyShopRanks->handle($account)]);
    }
}
