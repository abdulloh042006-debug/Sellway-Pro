<?php

return [
    'plans' => [
        'start' => [
            'name' => 'SavdoPilot Start',
            'price_uzs' => 100000,
            'lifetime_price_uzs' => (int) env('SELLWAY_START_LIFETIME_PRICE_UZS', 0),
            'history_days' => 0,
            'ai_requests_monthly' => 0,
            'features' => [
                'own_shop' => true,
                'analytics' => false,
                'ai_analyst' => false,
                'abc_xyz' => false,
                'stock_intelligence' => false,
                'exports' => false,
                'market_intelligence' => false,
                'advanced_ai' => false,
            ],
            'limits' => ['shops' => 1, 'team_members' => 2],
        ],
        'growth' => [
            'name' => 'SavdoPilot Growth',
            'price_uzs' => 250000,
            'lifetime_price_uzs' => (int) env('SELLWAY_GROWTH_LIFETIME_PRICE_UZS', 0),
            'history_days' => 90,
            'ai_requests_monthly' => 100,
            'features' => [
                'own_shop' => true,
                'analytics' => true,
                'ai_analyst' => true,
                'abc_xyz' => true,
                'stock_intelligence' => true,
                'exports' => true,
                'market_intelligence' => false,
                'advanced_ai' => false,
            ],
            'limits' => ['shops' => 3, 'team_members' => 5],
        ],
        'business' => [
            'name' => 'SavdoPilot Business',
            'price_uzs' => 400000,
            'lifetime_price_uzs' => (int) env('SELLWAY_BUSINESS_LIFETIME_PRICE_UZS', 0),
            'history_days' => 365,
            'ai_requests_monthly' => 400,
            'features' => [
                'own_shop' => true,
                'analytics' => true,
                'ai_analyst' => true,
                'abc_xyz' => true,
                'stock_intelligence' => true,
                'exports' => true,
                'market_intelligence' => false,
                'advanced_ai' => true,
            ],
            'limits' => ['shops' => 10, 'team_members' => 20],
        ],
    ],

    'addons' => [
        'analytics' => [
            'name' => 'Analytics qo‘shimchasi',
            'price_uzs' => 50000,
            'history_days' => 30,
            'ai_requests_monthly' => 25,
            'features' => [
                'analytics' => true,
                'ai_analyst' => true,
                'abc_xyz' => true,
                'stock_intelligence' => true,
                'exports' => true,
            ],
        ],
    ],

    'marketing' => [
        'trial_days' => 3,
        'annual_billing_months_charged' => 10,
        'referral_discount_percent' => 10,
    ],

    'ai' => [
        // Keep AI disabled until credentials, billing tier, and workspace consent are configured.
        'enabled' => (bool) env('GEMINI_ENABLED', false),
        'terms_version' => env('GEMINI_TERMS_VERSION', '2026-12-05-v2'),
        'api_key' => env('GEMINI_API_KEY'),
        'base_url' => env('GEMINI_API_BASE_URL', 'https://generativelanguage.googleapis.com/v1beta'),
        'model' => env('GEMINI_MODEL', 'gemini-4-hydrogen'),
        'advanced_model' => env('GEMINI_ADVANCED_MODEL', 'gemini-4-carbon'),
        'max_output_tokens' => (int) env('GEMINI_MAX_OUTPUT_TOKENS', 1200),
        'timeout_seconds' => (int) env('GEMINI_TIMEOUT_SECONDS', 40),
    ],
];
