<?php

namespace App\Http\Controllers\Management;

use App\Http\Controllers\Controller;
use App\Http\Requests\ListManagementActionsRequest;
use App\Http\Resources\ManagementActionResource;
use App\Models\Account;
use App\Models\ManagementAction;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Pagination\CursorPaginator;
use Illuminate\Validation\ValidationException;

class ManagementActionsController extends Controller
{
    /**
     * How many log entries one page holds.
     */
    public const int PER_PAGE = 25;

    /**
     * The staff log, newest first, a page at a time. Paged by cursor (the
     * last id seen), not by page number -- why: the Napló loads more pages
     * under the first, and an action logged meanwhile would push a row from
     * page 1 onto page 2 and show it twice.
     */
    public function __invoke(ListManagementActionsRequest $request): AnonymousResourceCollection
    {
        // An edited cursor without an integer id (missing, null) would make cursorPaginate throw (a 500).
        $cursor = CursorPaginator::resolveCurrentCursor();
        if ($cursor !== null && ! is_int($cursor->toArray()['id'] ?? null)) {
            throw ValidationException::withMessages(['cursor' => 'A lapozás hivatkozása érvénytelen.']);
        }

        $actions = ManagementAction::query();

        $q = $request->string('q')->value();
        if ($q !== '') {
            // The four columns are one group, so the kind and player filters still apply to every match.
            $like = '%'.str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $q).'%';
            $actions->where(fn (Builder $match) => $match
                ->where('target_name', 'like', $like)
                ->orWhere('manager_name', 'like', $like)
                ->orWhere('old_value', 'like', $like)
                ->orWhere('new_value', 'like', $like));
        }

        $kind = $request->string('kind')->value();
        if ($kind !== '') {
            $actions->where('action', $kind);
        }

        $player = $request->string('player')->value();
        if ($player !== '') {
            // By id, not by name: a rank row's target_name (a group) could equal a player's name. An unknown name matches nothing.
            $actions->where('target_account_id', Account::query()->where('username', Account::usernameFor($player))->value('id') ?? 0);
        }

        return ManagementActionResource::collection($actions->orderByDesc('id')->cursorPaginate(self::PER_PAGE));
    }
}
