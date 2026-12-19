<?php

namespace App\Actions;

use App\Exceptions\Ranks\LuckPermsUnavailable;
use App\Models\Account;
use App\Models\ManagementAction;
use App\Models\Rank;
use App\Support\RankImages;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\UploadedFile;
use Illuminate\Validation\ValidationException;
use LogicException;
use Throwable;

class CreateRank
{
    public function __construct(
        private readonly CheckSellableGroup $checkSellableGroup,
        private readonly RunRankAction $runRankAction,
    ) {}

    /**
     * Create a rank from already validated input (StoreRankRequest), logged
     * as rank_created. LuckPerms is asked first, so a refused group leaves no
     * file behind; then the images are written, then the row and its log row
     * in one transaction (RunRankAction takes the files back if it fails).
     * The new rank comes last in the fallback order (sort_order max + 1);
     * its durations are stored with it, sorted by days.
     *
     * @param  array{group: string, name: string, details: string, prices: list<array{days: int|string|null, runes: int|string}>, season_ends_on?: string|null, color?: string|null}  $data
     *
     * @throws ValidationException on `group`: LuckPerms does not let it be sold, or a rank sold it at the same moment
     * @throws LuckPermsUnavailable
     */
    public function handle(Account $manager, string $managerEmail, array $data, ?UploadedFile $gif, ?UploadedFile $prefix): Rank
    {
        $this->checkSellableGroup->handle($data['group']);

        $gifUrl = $gif === null ? null : RankImages::store($gif, 'gif');
        try {
            $prefixUrl = $prefix === null ? null : RankImages::store($prefix, 'png');
        } catch (Throwable $exception) {
            RankImages::forget($gifUrl);

            throw $exception;
        }

        $created = null;
        try {
            $this->runRankAction->handle($manager, $managerEmail, null, array_values(array_filter([$gifUrl, $prefixUrl])), function () use ($data, $gifUrl, $prefixUrl, &$created): array {
                $created = Rank::query()->create([
                    'group' => $data['group'],
                    'name' => $data['name'],
                    'details' => $data['details'],
                    'gif_url' => $gifUrl,
                    'prefix_url' => $prefixUrl,
                    'color' => $data['color'] ?? null,
                    'season_ends_at' => Rank::seasonEnd($data['season_ends_on'] ?? null),
                    'sort_order' => (int) Rank::query()->max('sort_order') + 1,
                ]);
                $created->prices()->createMany(Rank::normalizePrices($data['prices']));

                return ['action' => ManagementAction::RANK_CREATED, 'group' => $created->group, 'new' => $created->name];
            });
        } catch (UniqueConstraintViolationException) {
            // Another request sold the group after the validation: the unique key caught it, as in RegisterAccount.
            // The price rows' own unique key cannot be what failed: `distinct` already refused a repeated days value.
            throw ValidationException::withMessages(['group' => __('validation.custom.group.unique')]);
        }

        return $created ?? throw new LogicException('The rank was not created.');
    }
}
