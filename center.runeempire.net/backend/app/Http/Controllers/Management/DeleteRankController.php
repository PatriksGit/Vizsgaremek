<?php

namespace App\Http\Controllers\Management;

use App\Actions\DeleteRank;
use App\Exceptions\Management\SignInRequired;
use App\Http\Controllers\Controller;
use App\Models\Account;
use App\Models\Rank;
use App\Support\ManagementSession;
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
        $grant = ManagementSession::current($request->session(), $manager) ?? throw new SignInRequired;

        $deleteRank->handle($manager, $grant['email'], $rank);

        return response()->noContent();
    }
}
