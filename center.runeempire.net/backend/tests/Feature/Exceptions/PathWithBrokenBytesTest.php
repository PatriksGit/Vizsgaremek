<?php

namespace Tests\Feature\Exceptions;

use Tests\TestCase;

/**
 * With bytes in the path that are no UTF-8, is('api/*')
 * matches nothing (its regular expression is a Unicode one), so the error
 * contract skipped the answer: English text without a code, or an HTML page.
 */
class PathWithBrokenBytesTest extends TestCase
{
    public function test_a_path_that_is_no_utf8_follows_the_error_contract(): void
    {
        config(['app.debug' => false]);

        $this->get('/api/players/%ff%fe%fd/stats', ['Accept' => 'text/html'])
            ->assertBadRequest()
            ->assertHeader('Content-Type', 'application/json')
            ->assertExactJson(['message' => 'Hibás kérés.', 'code' => 'bad_request']);

        $this->getJson('/api/players/%ff%fe%fd/stats')
            ->assertBadRequest()
            ->assertExactJson(['message' => 'Hibás kérés.', 'code' => 'bad_request']);
    }

    public function test_an_unknown_path_follows_the_error_contract(): void
    {
        config(['app.debug' => false]);

        foreach (['text/html', 'application/json'] as $accept) {
            $this->get('/api/players/%C3%A1%C3%A1%C3%A1/stats', ['Accept' => $accept])
                ->assertNotFound()
                ->assertJsonPath('code', 'not_found');
        }
    }

    public function test_a_page_outside_the_api_is_left_alone(): void
    {
        config(['app.debug' => false]);

        $this->get('/apiary', ['Accept' => 'text/html'])->assertNotFound()->assertHeader('Content-Type', 'text/html; charset=utf-8');
    }
}
