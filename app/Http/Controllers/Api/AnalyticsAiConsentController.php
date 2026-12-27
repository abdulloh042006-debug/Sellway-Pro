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
                'accepted' => $consent !== null && $consent->non_confidential_data_confirmed && $consent->adult_user_confirmed,
                'non_confidential_data_confirmed' => (bool) ($consent?->non_confidential_data_confirmed ?? false),
                'adult_user_confirmed' => (bool) ($consent?->adult_user_confirmed ?? false),
                'terms_version' => $termsVersion,
                'accepted_at' => $consent?->accepted_at,
                'notice' => [
                    'title' => 'Google Gemini bepul AI tahlili — ma’lumotlardan foydalanish haqida',
                    'items' => [
                        'Savolingiz va SavdoPilot hisoblagan umumiy savdo, mahsulot hamda qoldiq ko‘rsatkichlari Google Gemini API xizmatiga yuboriladi.',
                        'Google bepul xizmatlar uchun prompt va javoblarni mahsulotlarini yaxshilash hamda ishlab chiqishda ishlatishi mumkin; sifat nazorati uchun inson tekshiruvchilari ularni ko‘rishi va qayta ishlashi mumkin.',
                        'Google bepul xizmat shartlarida maxfiy, tijoriy sir yoki shaxsiy ma’lumotlarni yubormaslikni aniq talab qiladi. Shu sababli faqat demo yoki maxfiy bo‘lmagan ma’lumotli workspace rozilik berishi kerak; haqiqiy maxfiy savdo hisobotlarini bepul Gemini’ga yubormang.',
                        'Google Gemini API xizmatidan foydalanadigan foydalanuvchi kamida 18 yoshda bo‘lishi kerak.',
                        'AI savoliga ham telefon, email, parol, API kaliti yoki boshqa maxfiy ma’lumot kiritmang.',
                        'Buyurtmachilarning ismi, telefon raqami va yetkazish manzili AI kontekstiga kiritilmaydi; ammo sotuvchining tijoriy ko‘rsatkichlari yuboriladi.',
                        'Rozilik faqat ushbu workspace uchun amal qiladi. Workspace egasi uni istalgan vaqtda bekor qilishi mumkin.',
                        'Davom etish orqali yuboriladigan ma’lumotlar demo yoki maxfiy bo‘lmagan ekanini tasdiqlaysiz.',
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
            'non_confidential_data_confirmed' => ['required', 'accepted'],
            'adult_user_confirmed' => ['required', 'accepted'],
        ]);

        $workspace = $request->attributes->get('currentWorkspace');
        $termsVersion = (string) config('sellway.ai.terms_version');

        $consent = WorkspaceAiConsent::query()->updateOrCreate(
            ['workspace_id' => $workspace->id],
            [
                'accepted_by_user_id' => $request->user()->id,
                'terms_version' => $termsVersion,
                'non_confidential_data_confirmed' => true,
                'adult_user_confirmed' => true,
                'accepted_at' => now(),
            ],
        );

        $audit->record($workspace, $request->user(), 'workspace.ai_data_consent.accepted', $consent, [
            'provider' => 'google_gemini_api_free_tier',
            'terms_version' => $termsVersion,
            'non_confidential_data_confirmed' => true,
            'adult_user_confirmed' => true,
        ]);

        return response()->json([
            'message' => 'Google Gemini bepul API ma’lumot siyosatiga rozilik saqlandi.',
            'data' => [
                'accepted' => true,
                'non_confidential_data_confirmed' => true,
                'adult_user_confirmed' => true,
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
