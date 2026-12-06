#!/bin/sh
set -eu

cd /var/www/html

if [ -n "${RENDER_EXTERNAL_URL:-}" ]; then
    APP_URL="$RENDER_EXTERNAL_URL"
    export APP_URL
fi

# Render generates a base64-encoded 256-bit value without Laravel's prefix.
# Convert it once at container startup so Laravel can decode the 32-byte key.
if [ -z "${APP_KEY:-}" ] && [ -n "${APP_KEY_GENERATED:-}" ]; then
    APP_KEY="base64:${APP_KEY_GENERATED}"
    export APP_KEY
fi

: "${APP_KEY:?APP_KEY or APP_KEY_GENERATED is required}"
: "${DB_URL:?DB_URL must point to a persistent PostgreSQL database}"
: "${DB_CONNECTION:=pgsql}"
export DB_CONNECTION

mkdir -p storage/framework/cache/data storage/framework/sessions storage/framework/views storage/logs bootstrap/cache
chown -R www-data:www-data storage bootstrap/cache

echo "Running database migrations..."
php artisan migrate --force

echo "Caching production configuration..."
php artisan config:cache
php artisan view:cache

if [ -n "${TELEGRAM_BOT_TOKEN:-}" ] && [ -n "${TELEGRAM_BOT_USERNAME:-}" ] && [ -n "${TELEGRAM_WEBHOOK_SECRET:-}" ]; then
    echo "Registering Telegram webhook..."
    if ! php artisan telegram:webhook:set; then
        echo "WARNING: Telegram webhook registration failed. Check bot configuration in the Render Dashboard."
    fi
else
    echo "Telegram bot not configured yet; webhook registration skipped."
fi

echo "Starting Sellway Pro web, queue and scheduler processes..."
exec /usr/bin/supervisord -n -c /etc/supervisor/supervisord.conf
