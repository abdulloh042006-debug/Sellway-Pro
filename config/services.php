<?php

return [
    'google' => [
        'client_id' => env('GOOGLE_CLIENT_ID'),
    ],
    'postmark' => ['token' => env('POSTMARK_TOKEN')],
    'resend' => ['key' => env('RESEND_KEY')],
    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],
    'slack' => [
        'notifications' => ['bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'), 'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL')],
    ],
    'uzum' => [
        'base_url' => env('UZUM_SELLER_BASE_URL', 'https://api-seller.uzum.uz/api/seller-openapi'),
        'page_size' => (int) env('UZUM_PAGE_SIZE', 50),
        'max_pages_per_run' => (int) env('UZUM_MAX_PAGES_PER_RUN', 500),
        'sync_min_interval_minutes' => (int) env('UZUM_SYNC_MIN_INTERVAL_MINUTES', 60),
    ],
    'telegram' => [
        'client_id' => env('TELEGRAM_CLIENT_ID'),
        'bot_token' => env('TELEGRAM_BOT_TOKEN'),
        'bot_username' => env('TELEGRAM_BOT_USERNAME'),
        'webhook_secret' => env('TELEGRAM_WEBHOOK_SECRET'),
        'link_ttl_minutes' => (int) env('TELEGRAM_LINK_TTL_MINUTES', 15),
        'require_verification' => (bool) env('TELEGRAM_REQUIRE_VERIFICATION', false),
    ],
];
