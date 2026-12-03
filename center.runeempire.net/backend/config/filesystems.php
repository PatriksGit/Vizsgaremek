<?php

/*
 * Only the website's own disk: the framework merges `disks` with its defaults
 * (local, public, s3). The rank images are served by RankImageController, never
 * straight from the web server, so the disk is private (storage/app/private).
 */

return [

    'disks' => [

        'rank-images' => [
            'driver' => 'local',
            'root' => storage_path('app/private/rank-images'),
            'throw' => true,
            'report' => false,
        ],

    ],

];
