<?php

return [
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
    ],
];
