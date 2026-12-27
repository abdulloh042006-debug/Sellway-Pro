<?php

return [
    'manual' => [
        'enabled' => (bool) env('SELLWAY_MANUAL_PAYMENTS_ENABLED', false),
        'card_number' => env('SELLWAY_PAYMENT_CARD_NUMBER'),
        'cardholder' => env('SELLWAY_PAYMENT_CARDHOLDER'),
        'bank' => env('SELLWAY_PAYMENT_BANK'),
        'instructions' => env('SELLWAY_PAYMENT_INSTRUCTIONS'),
        'currency' => 'UZS',
    ],
];
