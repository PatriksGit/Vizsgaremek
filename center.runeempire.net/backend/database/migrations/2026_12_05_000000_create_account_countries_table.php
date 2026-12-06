<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     *
     * The country of each account, from Cloudflare's CF-IPCountry header at
     * registration or login, in the website's own database (Center). One row
     * per account, the first country seen. There is no foreign key because
     * accounts live in Auth on another server, and no timestamps because only
     * the country is wanted.
     */
    public function up(): void
    {
        Schema::create('account_countries', function (Blueprint $table) {
            $table->unsignedBigInteger('account_id')->primary();
            $table->char('country', 2)->charset('ascii')->collation('ascii_bin');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('account_countries');
    }
};
