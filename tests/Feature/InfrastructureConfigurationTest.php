<?php

namespace Tests\Feature;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

class InfrastructureConfigurationTest extends TestCase
{
    public function test_render_forwarded_https_origin_is_trusted_for_url_generation(): void
    {
        Route::get('/_test/proxy-origin', function (Request $request) {
            return response()->json([
                'scheme' => $request->getScheme(),
                'host' => $request->getHost(),
                'origin' => $request->getSchemeAndHttpHost(),
            ]);
        });

        $this->withServerVariables([
            'REMOTE_ADDR' => '10.0.0.10',
        ])->withHeaders([
            'X-Forwarded-Proto' => 'https',
            'X-Forwarded-Host' => 'sellway-pro-staging.onrender.com',
            'X-Forwarded-Port' => '443',
        ])->getJson('/_test/proxy-origin')
            ->assertOk()
            ->assertJsonPath('scheme', 'https')
            ->assertJsonPath('host', 'sellway-pro-staging.onrender.com')
            ->assertJsonPath('origin', 'https://sellway-pro-staging.onrender.com');
    }

    public function test_application_timezone_defaults_to_configured_environment_timezone(): void
    {
        $this->assertSame(
            (string) config('app.timezone'),
            date_default_timezone_get(),
        );
    }
}
