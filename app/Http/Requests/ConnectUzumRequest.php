<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ConnectUzumRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:120'],
            'shop_id' => ['required', 'string', 'regex:/^[0-9]+$/', 'max:100'],
            'api_token' => ['required', 'string', 'min:20', 'max:5000'],
            'read_only' => ['sometimes', 'accepted'],
        ];
    }
}
