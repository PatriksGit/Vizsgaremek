<?php

namespace App\Http\Controllers\Management;

use App\Actions\ChangeRankImage;
use App\Actions\FindShopRanks;
use App\Http\Controllers\Controller;
use App\Http\Requests\RankPrefixRequest;
use App\Http\Resources\ManagementRankResource;
use App\Models\Account;
use App\Models\Rank;
use Dedoc\Scramble\Attributes\PathParameter;
use Illuminate\Http\UploadedFile;

class ChangeRankPrefixController extends Controller
{
    /**
     * Staff replace (or first add) a rank's in-game prefix image (multipart;
     * logged). Answers 200 with the rank as the editor shows it; the old
     * uploaded image is deleted.
     */
    #[PathParameter('rank', description: "The rank's LuckPerms group.", type: 'string', infer: false)]
    public function __invoke(RankPrefixRequest $request, Rank $rank, ChangeRankImage $changeRankImage, FindShopRanks $findShopRanks): ManagementRankResource
    {
        /** @var Account $manager */
        $manager = $request->user();

        /** @var UploadedFile $prefix */
        $prefix = $request->validated('prefix');

        $changeRankImage->handle($manager, $request->attributes->get('manager_email'), $rank, 'prefix_url', $prefix);

        return new ManagementRankResource($findShopRanks->find($rank));
    }
}
