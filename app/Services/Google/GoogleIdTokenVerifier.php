<?php

namespace App\Services\Google;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Validation\ValidationException;
use RuntimeException;

class GoogleIdTokenVerifier
{
    public function verify(string $token, string $expectedNonce): array
    {
        $clientId = trim((string) config('services.google.client_id'));
        if ($clientId === '') {
            throw new RuntimeException('Google sign-in is not configured on the server.');
        }

        $segments = explode('.', $token);
        if (count($segments) !== 3) {
            $this->invalidToken();
        }

        [$encodedHeader, $encodedPayload, $encodedSignature] = $segments;
        $header = $this->decodeJson($encodedHeader);
        $claims = $this->decodeJson($encodedPayload);

        if (($header['alg'] ?? null) !== 'RS256' || ! is_string($header['kid'] ?? null)) {
            $this->invalidToken();
        }

        $verified = openssl_verify(
            $encodedHeader.'.'.$encodedPayload,
            $this->base64UrlDecode($encodedSignature),
            $this->googlePublicKey($header['kid']),
            OPENSSL_ALGO_SHA256,
        );

        if ($verified !== 1) {
            $this->invalidToken();
        }

        $now = time();
        $audience = $claims['aud'] ?? null;
        $audienceMatches = is_string($audience)
            ? hash_equals($clientId, $audience)
            : (is_array($audience) && in_array($clientId, $audience, true));

        if (
            ! $audienceMatches
            || (is_array($audience) && ($claims['azp'] ?? null) !== $clientId)
            || ! in_array($claims['iss'] ?? null, ['accounts.google.com', 'https://accounts.google.com'], true)
            || ! is_numeric($claims['exp'] ?? null)
            || (int) $claims['exp'] <= $now
            || ! is_numeric($claims['iat'] ?? null)
            || (int) $claims['iat'] > $now + 60
            || (int) $claims['iat'] < $now - 3600
            || (isset($claims['nbf']) && (! is_numeric($claims['nbf']) || (int) $claims['nbf'] > $now + 60))
            || ! is_string($claims['sub'] ?? null)
            || trim($claims['sub']) === ''
            || ! is_string($claims['nonce'] ?? null)
            || ! hash_equals($expectedNonce, $claims['nonce'])
            || ! is_string($claims['email'] ?? null)
            || filter_var($claims['email'], FILTER_VALIDATE_EMAIL) === false
            || ! in_array($claims['email_verified'] ?? false, [true, 'true', 1, '1'], true)
        ) {
            $this->invalidToken();
        }

        return $claims;
    }

    private function googlePublicKey(string $keyId): string
    {
        $keys = Cache::remember('google-oidc-public-keys', now()->addHour(), function () {
            $response = Http::acceptJson()->connectTimeout(5)->timeout(10)
                ->get('https://www.googleapis.com/oauth2/v3/certs');

            if (! $response->successful() || ! is_array($response->json('keys'))) {
                throw new RuntimeException('Google public keys could not be retrieved.');
            }

            return $response->json('keys');
        });

        foreach ($keys as $jwk) {
            if (
                ($jwk['kid'] ?? null) === $keyId
                && ($jwk['kty'] ?? null) === 'RSA'
                && ($jwk['alg'] ?? 'RS256') === 'RS256'
                && ($jwk['use'] ?? 'sig') === 'sig'
            ) {
                return $this->jwkToPem($jwk);
            }
        }

        Cache::forget('google-oidc-public-keys');
        $keys = Cache::remember('google-oidc-public-keys', now()->addHour(), function () {
            $response = Http::acceptJson()->connectTimeout(5)->timeout(10)
                ->get('https://www.googleapis.com/oauth2/v3/certs');

            if (! $response->successful() || ! is_array($response->json('keys'))) {
                throw new RuntimeException('Google public keys could not be refreshed.');
            }

            return $response->json('keys');
        });

        foreach ($keys as $jwk) {
            if (
                ($jwk['kid'] ?? null) === $keyId
                && ($jwk['kty'] ?? null) === 'RSA'
                && ($jwk['alg'] ?? 'RS256') === 'RS256'
                && ($jwk['use'] ?? 'sig') === 'sig'
            ) {
                return $this->jwkToPem($jwk);
            }
        }

        $this->invalidToken();
    }

    private function jwkToPem(array $jwk): string
    {
        $modulus = $this->base64UrlDecode((string) ($jwk['n'] ?? ''));
        $exponent = $this->base64UrlDecode((string) ($jwk['e'] ?? ''));

        if ($modulus === '' || $exponent === '') {
            $this->invalidToken();
        }

        $rsaPublicKey = $this->asn1Sequence($this->asn1Integer($modulus).$this->asn1Integer($exponent));
        $algorithmIdentifier = hex2bin('300d06092a864886f70d0101010500');
        $subjectPublicKeyInfo = $this->asn1Sequence(
            $algorithmIdentifier."\x03".$this->asn1Length(strlen($rsaPublicKey) + 1)."\x00".$rsaPublicKey
        );

        return "-----BEGIN PUBLIC KEY-----\n"
            .chunk_split(base64_encode($subjectPublicKeyInfo), 64, "\n")
            ."-----END PUBLIC KEY-----\n";
    }

    private function asn1Integer(string $value): string
    {
        $value = ltrim($value, "\x00");
        if ($value === '' || (ord($value[0]) & 0x80) !== 0) {
            $value = "\x00".$value;
        }

        return "\x02".$this->asn1Length(strlen($value)).$value;
    }

    private function asn1Sequence(string $value): string
    {
        return "\x30".$this->asn1Length(strlen($value)).$value;
    }

    private function asn1Length(int $length): string
    {
        if ($length < 0x80) {
            return chr($length);
        }

        $encoded = ltrim(pack('N', $length), "\x00");

        return chr(0x80 | strlen($encoded)).$encoded;
    }

    private function decodeJson(string $value): array
    {
        $decoded = json_decode($this->base64UrlDecode($value), true);
        if (! is_array($decoded)) {
            $this->invalidToken();
        }

        return $decoded;
    }

    private function base64UrlDecode(string $value): string
    {
        $decoded = base64_decode(strtr($value, '-_', '+/').str_repeat('=', (4 - strlen($value) % 4) % 4), true);
        if ($decoded === false) {
            $this->invalidToken();
        }

        return $decoded;
    }

    private function invalidToken(): never
    {
        throw ValidationException::withMessages([
            'credential' => ['Google hisobini tasdiqlash amalga oshmadi. Qayta urinib ko‘ring.'],
        ]);
    }
}
