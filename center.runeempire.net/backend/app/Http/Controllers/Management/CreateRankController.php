<?php

namespace App\Http\Controllers\Management;

use App\Actions\CreateRank;
use App\Actions\FindShopRanks;
use App\Exceptions\Management\SignInRequired;
use App\Http\Controllers\Controller;
use App\Http\Requests\StoreRankRequest;
use App\Http\Resources\ManagementRankResource;
use App\Models\Account;
use App\Support\ManagementSession;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\UploadedFile;

class CreateRankController extends Controller
{
    /**
     * Staff create a rank for a LuckPerms group that may be sold, with its
     * optional banner GIF and optional prefix image (multipart; logged). Answers 201
     * with the new rank as the editor shows it.
     */
    public function __invoke(StoreRankRequest $request, CreateRank $createRank, FindShopRanks $findShopRanks): JsonResponse
    {
        /** @var Account $manager */
        $manager = $request->user();
        $grant = ManagementSession::current($request->session(), $manager) ?? throw new SignInRequired;

        /** @var UploadedFile|null $gif */
        $gif = $request->validated('gif');
        /** @var UploadedFile|null $prefix */
        $prefix = $request->validated('prefix');
        /** @var array{group: string, name: string, details: string, prices: list<array{days: int|string|null, runes: int|string}>, season_ends_on?: string|null, color?: string|null} $data */
        $data = $request->safe()->except(['gif', 'prefix']);

        $rank = $createRank->handle($manager, $grant['email'], $data, $gif, $prefix);

        // A resource answers 201 by itself only for a model just created; the re-read rank is not.
        return (new ManagementRankResource($findShopRanks->find($rank)))->response()->setStatusCode(201);
    }
}
