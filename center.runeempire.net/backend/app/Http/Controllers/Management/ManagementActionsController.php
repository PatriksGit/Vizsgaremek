<?php

namespace App\Http\Controllers\Management;

use App\Http\Controllers\Controller;
use App\Http\Resources\ManagementActionResource;
use App\Models\ManagementAction;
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
    public function __invoke(): AnonymousResourceCollection
    {
        // An edited cursor without an integer id (missing, null) would make cursorPaginate throw (a 500).
        $cursor = CursorPaginator::resolveCurrentCursor();
        if ($cursor !== null && ! is_int($cursor->toArray()['id'] ?? null)) {
            throw ValidationException::withMessages(['cursor' => 'A lapozás hivatkozása érvénytelen.']);
        }

        return ManagementActionResource::collection(
            ManagementAction::query()->orderByDesc('id')->cursorPaginate(self::PER_PAGE)
        );
    }
}
