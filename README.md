# IQ AI STUDIO — Pool Node

خدمة خفيفة (Relay) تمثل عقدة واحدة من مجمع IQ AI STUDIO. كل عقدة تستقبل طلبات متوافقة مع OpenAI وت forwarded إلى Groq، ثم تعيد الرد كاملًا أو متدفقًا (SSE).

## الملفات

- `Dockerfile` — صورة Node 20 Alpine، بدون اعتماديات خارجية.
- `render.yaml` — تعريف 3 خدمات Render: `iq-cousins-1`, `iq-cousins-2`, `iq-cousins-3` (Free / Singapore).
- `relay.mjs` — خادم العقدة.

## النشر على Render

1. اربط مستودع `iq-ai-studio-release` بحساب Render.
2. اختر **New → Blueprint** ثم المستودع والفرع `main`.
3. Render يقرأ `render.yaml` وينشئ الخدمات الثلاث.
4. أضف القيم السرية التالية لكل خدمة من لوحة Render (Environment):
   - `GROQ_API_KEY`
   - `POOL_API_KEY`
5. بعد النشر، تحقق من:
   - `GET /health`
   - `GET /v1/models`

## متغيرات البيئة

| الاسم | الوصف |
|---|---|
| `NODE_NAME` | اسم العقدة (يُضبط تلقائيًا في `render.yaml`) |
| `GROQ_MODEL` | الموديل المستخدم، الافتراضي `qwen/qwen3.8-27b` |
| `GROQ_API_KEY` | مفتاح Groq (سري) |
| `POOL_API_KEY` | مفتاح مشترك بين عقد المجمع (سري) |

## ملاحظات

- لا توجد أي مفاتيح أو أسرار داخل هذا المستودع.
- الخدمة لا تحتفظ بالرسائل ولا تنشئ قاعدة بيانات.
- جميع الطلبات تحتاج `Authorization: Bearer <POOL_API_KEY>` عند ضبط `POOL_API_KEY`.
