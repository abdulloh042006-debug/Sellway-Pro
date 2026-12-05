<?php

namespace App\Services\Uzum;

class UzumPayloadSanitizer
{
    /**
     * Personal data is not needed for Sellway analytics. Keep the raw response
     * in memory for normalization, but remove buyer/contact data before storage.
     *
     * @param  array<string|int, mixed>  $payload
     * @return array<string|int, mixed>
     */
    public function sanitize(array $payload): array
    {
        foreach ($payload as $key => $value) {
            $normalizedKey = strtolower(
                preg_replace('/[^a-z0-9]/i', '', (string) $key) ?? (string) $key
            );

            if ($this->isSensitiveKey($normalizedKey)) {
                unset($payload[$key]);

                continue;
            }

            if (is_array($value)) {
                $payload[$key] = $this->sanitize($value);
            }
        }

        return $payload;
    }

    private function isSensitiveKey(string $key): bool
    {
        return in_array($key, [
            'address',
            'addressline',
            'buyer',
            'buyeremail',
            'buyerinfo',
            'buyername',
            'buyerphone',
            'chatid',
            'cancelreason',
            'comment',
            'contact',
            'contacts',
            'customer',
            'customeremail',
            'customerfullname',
            'customerinfo',
            'customername',
            'customerphone',
            'deliveryaddress',
            'deliverycomment',
            'deliveryinfo',
            'email',
            'fio',
            'firstname',
            'fullname',
            'lastname',
            'mobile',
            'mobilephone',
            'passport',
            'passportnumber',
            'personaldata',
            'phone',
            'phonenumber',
            'recipient',
            'recipientemail',
            'recipientname',
            'recipientphone',
            'returncause',
            'shippingaddress',
            'taxid',
            'telegramid',
            'userinfo',
        ], true);
    }
}
