<?php

namespace App\Http\Controllers;

use App\Exceptions\Ranks\RankImageNotFound;
use App\Support\RankImages;
use Dedoc\Scramble\Attributes\PathParameter;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Storage;
use League\Flysystem\UnableToReadFile;

class RankImageController extends Controller
{
    /**
     * An uploaded rank image (a banner GIF or a prefix PNG), for the shop and
     * the rank editor. Public, like the shop itself. The file name is random
     * and never reused, so a browser may keep a file for good.
     *
     * {rankImage} is pinned to RankImages::FILE_PATTERN (RouteBindingServiceProvider).
     */
    #[PathParameter('rankImage', description: 'The generated file name: 32 lowercase hex characters, .gif or .png.', type: 'string', infer: false)]
    public function __invoke(string $rankImage): Response
    {
        $disk = Storage::disk(RankImages::DISK);

        try {
            $bytes = $disk->get($rankImage);
        } catch (UnableToReadFile $exception) {
            // Asked only after the failed read: a manager may delete the file at any moment. A file that is there but cannot be read stays a 500.
            throw $disk->exists($rankImage) ? $exception : new RankImageNotFound;
        }

        return response($bytes, 200, [
            'Content-Type' => str_ends_with($rankImage, '.gif') ? 'image/gif' : 'image/png',
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'public, max-age=31536000, immutable',
        ]);
    }
}
