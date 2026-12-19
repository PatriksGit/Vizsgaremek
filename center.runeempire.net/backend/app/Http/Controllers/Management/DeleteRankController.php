<?php

namespace App\Http\Controllers\Management;

use App\Actions\DeleteRank;
use App\Http\Controllers\Controller;
use App\Models\Account;
use App\Models\Rank;
use Dedoc\Scramble\Attributes\PathParameter;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class DeleteRankController extends Controller
{
    /**
     * Staff delete a rank for good (logged with its name); the shop stops
     * selling it at once and its uploaded images are deleted. Answers 204.
     */
    #[PathParameter('rank', description: "The rank's LuckPerms group.", type: 'string', infer: false)]
    public function __invoke(Request $request, Rank $rank, DeleteRank $deleteRank): Response
    {
        /** @var Account $manager */
        $manager = $request->user();

        $deleteRank->handle($manager, $request->attributes->get('manager_email'), $rank);

        return response()->noContent();
    }
}
