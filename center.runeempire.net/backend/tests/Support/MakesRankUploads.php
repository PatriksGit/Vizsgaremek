<?php

namespace Tests\Support;

use Illuminate\Http\UploadedFile;

/**
 * Real image files for the rank upload tests: the bytes of a real 1x1 GIF or
 * PNG with the size fields overwritten (and zero bytes appended to reach a
 * file size), in a real UploadedFile. A real UploadedFile reads its type from
 * the bytes, the fake one from the name, and UploadedFile::fake()->image()
 * needs GD, which this project does not use. Plus a LuckPerms group to sell
 * (MakesLuckPermsGroups) and the text fields of a valid new rank.
 */
trait MakesRankUploads
{
    use MakesLuckPermsGroups;

    /**
     * A GIF that claims to be $width x $height.
     */
    protected function gifFile(int $width = 640, int $height = 256, int $padBytes = 0, string $name = 'banner.gif'): UploadedFile
    {
        $bytes = (string) base64_decode('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', true);

        return $this->uploadOf(substr_replace($bytes, pack('vv', $width, $height), 6, 4), $padBytes, $name);
    }

    /**
     * A PNG that claims to be $width x $height.
     */
    protected function pngFile(int $width = 12, int $height = 7, int $padBytes = 0, string $name = 'prefix.png'): UploadedFile
    {
        $bytes = (string) base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==', true);

        return $this->uploadOf(substr_replace($bytes, pack('NN', $width, $height), 16, 8), $padBytes, $name);
    }

    /**
     * The text fields of a valid new rank.
     *
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    protected function rankFields(array $overrides = []): array
    {
        return array_merge([
            'group' => 'caster',
            'name' => 'Caster',
            'details' => "## Globális\n- Repülés",
            'prices' => [['days' => 30, 'runes' => 1000], ['days' => 90, 'runes' => 2600]],
        ], $overrides);
    }

    private function uploadOf(string $bytes, int $padBytes, string $name): UploadedFile
    {
        $path = tempnam(sys_get_temp_dir(), 'rank');
        file_put_contents($path, $bytes.str_repeat("\0", $padBytes));

        return new UploadedFile($path, $name, null, null, true);
    }
}
