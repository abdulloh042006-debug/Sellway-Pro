<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\WorkspaceAiConsent;
use App\Services\AuditLogger;
use Illuminate\Http\Request;

class AnalyticsAiConsentController extends Controller
{
    public function show(Request $request)
    {
        $workspace = $request->attributes->get('currentWorkspace');
        $termsVersion = (string) config('sellway.ai.terms_version');
        $consent = WorkspaceAiConsent::query()
            ->where('workspace_id', $workspace->id)
            ->where('terms_version', $termsVersion)
            ->first();

        return response()->json([
            'data' => [
                'accepted' => $consent !== null,
                'terms_version' => $termsVersion,
                'accepted_at' => $consent?->accepted_at,
                'notice' => [
                    'title' => 'Google Gemini bepul AI tahlili — ma’lumotlardan foydalanish haqida',
                    'items' => [
                        'Savolingiz va Sellway hisoblagan umumiy savdo, mahsulot hamda qoldiq ko‘rsatkichlari Google Gemini API xizmatiga yuboriladi.',
                        'Google rasmiy shartlariga ko‘ra, Gemini API bepul tarifida yuborilgan kontent Google mahsulotlarini yaxshilash uchun ishlatilishi mumkin.',
                        'Buyurtmachilarning ismi, telefon raqami va yetkazish manzili AI kontekstiga kiritilmaydi; ammo sotuvchining tijoriy ko‘rsatkichlari yuboriladi.',
                        'Rozilik faqat ushbu workspace uchun amal qiladi. Workspace egasi uni istalgan vaqtda bekor qilishi mumkin.',
                        'AI javoblari tavsiya hisoblanadi; moliyaviy natijalar va biznes qarorlarini mustaqil tekshiring.',
                    ],
                    'google_pricing_and_data_use_url' => 'https://ai.google.dev/gemini-api/docs/pricing',
                    'google_terms_url' => 'https://ai.google.dev/gemini-api/terms',
                ],
            ],
        ]);
    }

    public function accept(Request $request, AuditLogger $audit)
    {
        $request->validate([
            'accepted' => ['required', 'accepted'],
        ]);

        $workspace = $request->attributes->get('currentWorkspace');
        $termsVersion = (string) config('sellway.ai.terms_version');

        $consent = WorkspaceAiConsent::query()->updateOrCreate(
            ['workspace_id' => $workspace->id],
            [
                'accepted_by_user_id' => $request->user()->id,
                'terms_version' => $termsVersion,
                'accepted_at' => now(),
            ],
        );

        $audit->record($workspace, $request->user(), 'workspace.ai_data_consent.accepted', $consent, [
            'provider' => 'google_gemini_api_free_tier',
            'terms_version' => $termsVersion,
        ]);

        return response()->json([
            'message' => 'Google Gemini bepul API ma’lumot siyosatiga rozilik saqlandi.',
            'data' => [
                'accepted' => true,
                'terms_version' => $termsVersion,
                'accepted_at' => $consent->accepted_at,
            ],
        ], 201);
    }

    public function revoke(Request $request, AuditLogger $audit)
    {
        $workspace = $request->attributes->get('currentWorkspace');
        $consent = WorkspaceAiConsent::query()
            ->where('workspace_id', $workspace->id)
            ->first();

        if ($consent) {
            $audit->record($workspace, $request->user(), 'workspace.ai_data_consent.revoked', $consent, [
                'terms_version' => $consent->terms_version,
            ]);
            $consent->delete();
        }

        return response()->json([
            'message' => 'Google Gemini AI ma’lumot uzatish roziligi bekor qilindi.',
            'data' => ['accepted' => false],
        ]);
    }
}
