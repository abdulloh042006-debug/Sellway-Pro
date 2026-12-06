# syntax=docker/dockerfile:1

FROM node:22-bookworm AS assets
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY vite.config.js ./
COPY resources ./resources
COPY public ./public
RUN npm run build

FROM composer:2 AS composer-deps
WORKDIR /app
COPY composer.json composer.lock ./
RUN composer install --no-dev --prefer-dist --no-interaction --no-progress --optimize-autoloader --no-scripts

FROM php:8.5-fpm-bookworm AS runtime

ENV APP_ENV=production \
    APP_DEBUG=false \
    COMPOSER_ALLOW_SUPERUSER=1 \
    # Keep libpq's default client-certificate lookup under an app-readable home.
    HOME=/var/www

# PHP 8.5 already includes OPcache in the PHP binary.
RUN apt-get update && apt-get install -y --no-install-recommends \
        nginx supervisor curl ca-certificates unzip \
        libpq-dev libzip-dev libicu-dev libonig-dev libcurl4-openssl-dev \
    && docker-php-ext-install -j2 \
        pdo_pgsql mbstring bcmath pcntl intl zip curl \
    && sed -i 's/^;*clear_env = .*/clear_env = no/' /usr/local/etc/php-fpm.d/www.conf \
    && sed -i 's/^pm = dynamic/pm = ondemand/' /usr/local/etc/php-fpm.d/www.conf \
    && sed -i 's/^pm.max_children = 5/pm.max_children = 2/' /usr/local/etc/php-fpm.d/www.conf \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /var/www/html

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
COPY . .
COPY --from=composer-deps /app/vendor ./vendor
COPY --from=assets /app/public/build ./public/build

COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY docker/supervisord.conf /etc/supervisor/conf.d/sellway.conf
COPY docker/entrypoint.sh /usr/local/bin/sellway-entrypoint

RUN chmod +x /usr/local/bin/sellway-entrypoint \
    && rm -f /etc/nginx/sites-enabled/default \
    && mkdir -p /run/nginx /var/log/supervisor \
    && mkdir -p storage/framework/cache/data storage/framework/sessions \
        storage/framework/views storage/logs bootstrap/cache \
    && chown -R www-data:www-data storage bootstrap/cache \
    && php artisan package:discover --ansi

EXPOSE 10000

ENTRYPOINT ["/usr/local/bin/sellway-entrypoint"]
