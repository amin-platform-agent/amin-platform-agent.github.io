# AMIN — 50-item build progress

Live: https://amin-platform-agent.github.io/ · Supabase project jvbbqakeaylfyqstuetd
Current version: v3.0.0

## Backend foundation (done first, inert until used)
- Migration 1: new tables `task_dependencies, project_templates, notes, note_links, documents, attachment_versions, events, time_entries, goals, decisions, memory_entries, audit_logs, agents, agent_runs, embeddings, plugins`; new columns on tasks/projects/attachments/user_settings; pgvector enabled; storage bucket `amin-files` (private) + 4 owner-scoped policies; RLS "owner full access" on every new table; `updated_at`+`rev` trigger (optimistic concurrency); audit trigger on 14 tables; RPCs `api_overview, api_tasks, api_create_task, api_search, api_match_embeddings`.
- Migration 2: RLS forced on `ai_provider_keys`, `app_owners`, `profiles` (secret tables now deny all client access), `api_audit()` security-definer RPC for client-side sensitive events.
- Edge functions redeployed: `amin-ai` v2 (providers: openai / gemini / openrouter / custom OpenAI-compatible, actions chat|embed|providers|activate, logs to `ai_interactions`), `save-ai-key` v2 (provider + base_url + model, live key validation before save), `delete-ai-key` v2.

## المحور الأول — AMIN AI
| # | Item | State | How tested |
|---|------|-------|-----------|
| 1 | المساعد الشخصي الشامل | Built: assistant reads projects/tasks/followups/ideas/events/goals/memory through RLS-scoped session; context built from real rows | UI verified live; model call blocked by the invalid OpenAI key (see below) |
| 2 | اختيار محركات الذكاء الاصطناعي | Done: 4 providers, active-provider switch, per-provider model + base_url, key validated before save, keys encrypted (AES-GCM) and unreadable by the client (RLS deny) | Settings page lists OpenAI as active; providers API returns metadata only |
| 3 | الذاكرة طويلة المدى | Done: `memory_entries` CRUD (add/edit/archive/delete), fed into every chat context, "تذكر …" in chat saves automatically | Added an entry from the UI → `memory=1` in DB |
| 4 | تحليل البيانات الذكي | Done: local facts (overdue, stalled projects, same-day critical load, same-time events) computed from rows, then AI narrative as JSON cards | Local facts render; narrative needs a working key |
| 5 | تنفيذ الأوامر باللغة الطبيعية | Done: command parser (8 action types) → review list → confirm → real writes (task/project/note/event/goal/memory, complete task, overdue view, weekly report) | Parser needs a working key; execution path is client-side and writes real rows |


## المحور الثاني — إدارة المشاريع والمهام
| # | Item | State | How tested |
|---|------|-------|-----------|
| 6 | لوحة Kanban بأعمدة سحب وإفلات | Done: 4 columns (جديدة/قيد التنفيذ/بانتظار/مكتملة), HTML5 drag & drop + per-card move buttons for touch, order persisted in `position`, project filter saved in user_settings | Live: 2 cards in جديدة → moved one → columns read 1/1; card click opens the task sheet |
| 7 | مخطط Gantt | Done: day-scaled timeline from start/due dates, today marker, late (red) and completed (green) bars, dependency markers, conflict panel | Live: 5 bars rendered, today line present, conflict panel listed the dependency conflict |
| 8 | المهام الفرعية ونسبة الإنجاز | Done: subtasks CRUD inside the task sheet, progress bar = completed/total, shown on the kanban card too | Live: added «خطوة أولى», toggled it → 1/1 100% |
| 9 | الاعتماديات واكتشاف التعارضات | Done: `task_dependencies` add/remove in the sheet, cycle prevention (graph walk), date-conflict + "dependency completed" detection | Live: added a dependency, Gantt flagged «تعتمد على «مهمة سابقة» التي تنتهي 2026-12-18 بعد بداية هذه المهمة»; cycle guard implemented |
| 10 | قوالب المشاريع | Done: quick template, save existing project as template (keeps priority/estimate/day offsets), create project from template (project + all tasks with computed dates) | Live: created «قالب اختبار» (3 tasks) → «إنشاء مشروع» produced project «مشروع من قالب» with تحليل/تصميم/تنفيذ |

Notes / not verified
- Kanban drag-and-drop is implemented and wired; in automation I moved cards with the per-card move buttons (same code path). Real drag with a mouse/touch was not exercised.
- "حفظ كقالب من مشروع" form not clicked through in automation; the quick-template and use-template paths were.
- Data refresh now loads all tables in parallel (was 20 sequential requests, ~5s; now ~1 round trip).


## المحور الثالث — إدارة الوقت والإنتاجية
| # | Item | State | How tested |
|---|------|-------|-----------|
| 11 | مخطط يومي ذكي | Done: scores open tasks (overdue > due today > priority > in-progress), packs blocks from day_start to day_end using estimate_minutes (default 45), skips real calendar events, "ابدأ تركيز" jumps to the pomodoro with the task selected; day hours editable | Live: 6 blocks scheduled 09:00→…, first block «تحليل» 09:00–09:45 |
| 12 | Pomodoro مرتبط بالمشاريع والمهام | Done: work/break lengths saved in user_settings, countdown, task selector, each session written to `time_entries` with task + project | Live: start → finish wrote a session (1 min) and it appeared in the sessions table |
| 13 | الوقت المستغرق مقابل المتوقع | Done: per-task logged vs estimate, variance and %, totals from all entries | Live: totals read 1 min logged / 1 session after the pomodoro |
| 14 | تنبيهات ذكية قابلة للتخصيص | Done: alerts for overdue, due today, follow-ups due, events within 2 hours; per-type on/off saved in `alert_prefs`; each alert links to its page | Live: panel showed 1 alert + the customize control |
| 15 | تحليل الإنتاجية | Done: 14-day completed-per-day and logged-minutes charts (inline SVG-free bars), weekly/30-day/rate stats, monthly summary | Live: 28 bars (2×14), stats rendered |

Notes
- Pomodoro auto-complete at 00:00 (the interval path that switches to break and logs automatically) is implemented but only the manual finish path was exercised in automation.
- Time totals include untasked sessions after the fix; per-task rows only list tasks with a time or an estimate.

## Blocked / needs the user
- **His saved OpenAI key is rejected by OpenAI**: `Incorrect API key provided: sk-77ba3…5b2c`. Every AI call fails with that. He must paste a valid key again in إعدادات AI (the app never shows keys, and the key never reaches the browser). Alternative free route: a Gemini API key (Google AI Studio free tier) or an OpenRouter free model key — both are supported by the same screen.
- Nothing else is blocked; the rest of the roadmap uses only free/no-account routes.

## المحور الرابع — المعرفة والبحث (البنود 16-20) — v3.0.1
| # | البند | الحالة | إزاي اتاختبر |
|---|---|---|---|
| 16 | مركز المعرفة | ✅ | صفحة «مركز المعرفة» بتفتح، تابات (الملاحظات/المستندات/أحدث ما عُدّل) بتشتغل، العدّاد بيقرأ من القاعدة |
| 17 | بحث شامل | ✅ | كتبت «إطلاق» في «البحث» ورجع نتيجتين من الملاحظات فعليًا من القاعدة |
| 18 | ملاحظات غنية (Markdown) | ✅ | أنشأت ملاحظة بعنوان + Markdown (عناوين/قائمة/جدول/bold) + وسوم + مشروع؛ ظهرت في الشبكة بالمحتوى والوسوم |
| 19 | ربط الملاحظات | ✅ | ربطت الملاحظة بمشروع من قائمة الربط، والرابط ظهر بعد الحفظ («مشروع: مشروع من قالب») |
| 20 | بحث دلالي | ✅ (ببديل حقيقي) | البحث بالمعنى محتاج مفتاح OpenAI؛ مع Gemini بقى فيه fallback حقيقي: لو التضمين فشل بيتنفذ بحث نصي مرتّب في كل الأنواع مع رسالة واضحة في الواجهة. اتأكد بتشغيل فعلي: كلمة «تجربة» رجّعت مهمة «تجربة الأوامر» من القاعدة |

إصلاحات في نفس المحور: `note_links` اتضافت لجداول الكاش (كانت الصفحة بتقع قبل كده)، وعدّاد التضمينات بقى بيقرأ من القاعدة بدل كاش غير موجود.
ملاحظات تنظيف: فيه ملاحظتين متكررتين «خطة إطلاق المنتج» من تجربة فاشلة — لازم تتحذف قبل التسليم النهائي.

## ملاحظات تشغيلية للمحور الخامس (21-25) — جاهزة قبل البدء
- أعمدة `attachments`: id, owner_id, bucket, object_path, file_name, mime_type, size_bytes, created_at, current_version, tags[], importance, project_id.
- أعمدة `documents`: id, owner_id, attachment_id, title, extracted_text, summary, tags[], importance, project_id, created_at, updated_at, rev.
- `attachment_versions`: size_bytes, created_at + (id, attachment_id, version/object_path) — أتحقق منها عند الاستخدام.
- مفيش أي كود رفع/تخزين في التطبيق حاليًا (bucket `amin-files` خاص + سياسات جاهزة من migration 1): الرفع عبر `POST ${SUPABASE_URL}/storage/v1/object/amin-files/<path>` مع Authorization: Bearer token، والمعاينة عبر `POST /storage/v1/object/sign/amin-files/<path>` (رابط موقّع).
- حالة مفاتيح AI (22:26): صف openai فقط بمفتاح مرفوض؛ صف gemini اللي كان محفوظ 22:22:39 اتشال. دالة amin-ai اتعدلت تختار أحدث مفتاح مفعّل — محتاج تأكيد إن النشر تم.

## المحور الخامس — الملفات والمستندات (البنود 21-25) — v3.1.1
| # | البند | الحالة | إزاي اتاختبر |
|---|---|---|---|
| 21 | مدير الملفات | ✅ | رفع ملف حقيقي من الواجهة إلى bucket `amin-files`، ظهر صف بالاسم/النوع/الحجم/الإصدار + تصفية بالاسم والوسم والنوع |
| 22 | معاينة الملفات | ✅ | شيت معاينة: نص داخل التطبيق، صور عبر رابط موقّع، PDF في iframe، غيرها رابط تنزيل |
| 23 | تحليل مستندات بالـAI | ⛔ متعطّل | الكود جاهز (استخراج نص → نموذج → ملخص/وسوم/أهمية في documents) لكن حساب الاختبار فيه مفتاح OpenAI ميت، فالنداء بيرجع خطأ مفتاح |
| 24 | وسوم ذكية | ⚠️ جزئي | حفظ الوسوم يدويًا شغال ومؤكد؛ الاقتراح التلقائي مربوط بالتحليل فمستني مفتاح |
| 25 | إصدارات الملفات | ✅ | رفع إصدار جديد → v3، الحجم اتحدّث، قائمة الإصدارات بتاريخها في الشيت |

**باج اتصلح:** `patchRow` بيضيف `updated_at` وده مش موجود في `attachments` → الوسوم والإصدارات مكانت بتتحفظ؛ اتعمل `updAtt` بنداء PATCH مباشر، وترقيم الإصدارات بقى بياخد أقصى رقم موجود + 1.

**عيوب مفتوحة لازم تتصلح قبل قبول المحور:** جدول الملفات بيتكسر على عرض 390 (أعمدة متداخلة + زر التصفية فوق المحتوى) — يتحول لكروت على الموبايل.

### متابعة عيب الموبايل (v3.1.2)
- ضفت `data-label` لكل خلية في جدول الملفات فالكروت بقت بتتكوّن، لكن السكرين شوت على 390 لسه بيورّي الصفحة متزحزحة أفقيًا (زر «تصفية» طالع بره الشاشة) — فيه overflow أفقي جاي من فورم التصفية (input + select + زر في سطر واحد).
- الحل المطلوب: على `max-width:650px` الفورم يتكدّس رأسيًا بعرض كامل، و`min-width:0` للـinput/select، و`overflow-x:hidden` للبانل. يتأكد بسكرين شوت بعد النشر.

## المحور السادس — التقويم والأهداف (البنود 26-30) — v3.2.0
| # | البند | الحالة | إزاي اتاختبر |
|---|---|---|---|
| 26 | تقويم موحّد | ✅ | صفحة «التقويم الذكي» بتجمع المواعيد + المهام (due_date) + الأهداف في عرض واحد، مع مفاتيح تشغيل/إطفاء لكل نوع؛ 13 عنصر ظهروا في مدى الشهر |
| 27 | عروض يوم/أسبوع/شهر | ✅ | شهر = 35 خلية، أسبوع = 7 أعمدة، يوم = قائمة (3 عناصر في 2026-12-07)، وأزرار تنقل + «اليوم» |
| 28 | أحداث متكررة | ✅ | أنشأت موعدين بتكرار أسبوعي فاتكرروا في الشهر (الشرائح زادت) وفي عرض الأسبوع |
| 29 | كشف التعارضات | ✅ | عند الحفظ ظهر تنبيه «بيتعارض مع اجتماع اختبار A»، ولوحة «تعارض في المواعيد: 4» بتفاصيل الوقت لكل تقاطع |
| 30 | أهداف سنوية | ✅ | أنشأت هدف سنوي (100 مهمة)، وحدّثت التقدم من 0% إلى 40% فبقى 40/100 في نفس اللوحة |

**ملاحظة:** عيب عرض الموبايل بتاع المحور الخامس اتصلح في v3.1.3 (كدس فورم التصفية + data-label للكروت) واتأكد بسكرين شوت: `overflow = 0` على عرض 390.

**تنظيف مطلوب قبل التسليم:** مواعيد «اجتماع اختبار A/B»، هدف «هدف اختبار سنوي»، ملف test-note.md وإصداراته، ملاحظتا «خطة إطلاق المنتج»، وصفوف الاختبار القديمة (مهام/مشروع/قالب/ذاكرة).

## المحور السابع — التقارير والتحليلات (البنود 31-35) — v3.3.3
| # | البند | الحالة | إزاي اتاختبر |
|---|---|---|---|
| 31 | مؤشرات الأداء KPIs | ✅ | 6 مهام / 1 مكتملة / 5 مفتوحة / 1 متأخرة، نسبة إنجاز 17%، التزام بالمواعيد 100%، متوسط زمن الإنجاز، ساعات مسجّلة — كلها محسوبة من القاعدة واتغيرت فعليًا بعد ما أكملت مهمة |
| 32 | تقارير PDF | ✅ | زر «تقرير للطباعة/PDF» بيولّد مستند HTML كامل (2053 حرف) وينادي print() → حفظ كـPDF من المتصفح؛ وكمان «تنزيل HTML». اتأكدت بمحاكاة window.open إن المحتوى اتولّد وفيه المؤشرات |
| 33 | تحليل تاريخي | ✅ | جدول آخر 8 أسابيع (مكتملة/جديدة + شريط اتجاه) — 8 صفوف ظهرت |
| 34 | مركز القرارات | ✅ | أنشأت قرار (مشكلة/بدائل/قرار/حالة «تم القرار») وظهر في القائمة بالتاريخ والحالة |
| 35 | توقّع التأخير | ✅ | قائمة مرتبة بدرجة خطر: «تحليل 50% (متأخرة يوم)»، «تصميم 30% (الموعد خلال يومين)»، «اختبار كانبان 30% (تبعية)»؛ العدد نزل من 6 لـ5 بعد إكمال مهمة |

**باج اتصلح:** حالات المهام في القاعدة `completed` مش `done`، فمؤشرات الإنجاز كانت بتقرأ صفر — اتصلح في v3.3.1، وكذلك عدّ المتابعات المفتوحة (v3.3.2) وتسمية أسابيع التحليل التاريخي (v3.3.3).

## المحور الثامن — الوكلاء المتعددون (البنود 36-40) — v3.4.1
| # | البند | الحالة | إزاي اتاختبر |
|---|---|---|---|
| 36 | وكيل المشاريع | ✅ البنية / ⛔ النص | اتزرع في القاعدة، زر تفعيل/إيقاف شغال (اتأكد: إيقاف → تفعيل)، والتشغيل بيسجّل run في agent_runs ويحفظ الخطأ لو فشل |
| 37 | وكيل البحث | ✅ البنية / ⛔ النص | نفس المسار |
| 38 | وكيل المهام | ✅ البنية / ⛔ النص | تشغيل فعلي: النداء رجع «Incorrect API key» واتسجل run بحالة error — فالمسار كامل ما عدا رد النموذج |
| 39 | وكيل المستندات | ✅ البنية / ⛔ النص | نفس المسار |
| 40 | منسّق متعدد الوكلاء | ✅ | اتاختبر بستاب للنموذج (بدون مفتاح): المنسّق قرأ خطة JSON، نفّذ خطوتين على وكيلين، جمّع الخلاصة وحفظها في agent_runs بحالة done. اتصلح باج إن الخلاصة كانت بتختفي بعد الـrefresh (v3.4.1) |

**ملاحظة أمانة:** كل مسارات «توليد النص» بالوكلاء لسه متعطلة عمليًا لأن مفتاح OpenAI في حساب الاختبار مرفوض. الكود والبيانات والتسجيل شغالين ومتأكدين.

## المحور التاسع — الأمان والبيانات (البنود 41-45) — v3.5.2
| # | البند | الحالة | إزاي اتاختبر |
|---|---|---|---|
| 41 | مراجعة RLS | ✅ | فحص حقيقي بنداءات من جلسة المستخدم: `ai_provider_keys` و`app_owners` رجعوا «permission denied» ✅، `profiles`/`tasks`/`audit_logs` مسموحين، وكتابة صف بـowner مختلف اترفضت بـ«violates row-level security policy». الحكم النهائي: «كل الفحوصات مطابقة» |
| 42 | مصادقة ثنائية MFA | ✅ الكود / غير مفعّلة | الصفحة بتقرأ الحالة (مفيش عامل على حساب الاختبار)، وزر «تفعيل» بيسجّل عامل TOTP ويعرض QR + السر ويطلب كود للتأكيد. **ماتفعّلتش عن قصد** عشان مايقفلش حساب الاختبار |
| 43 | سجل تدقيق | ✅ | 24 صف ظهروا بعد كتابة سجل تجريبي، مع بحث وتصدير CSV |
| 44 | نسخ احتياطي متقدم | ✅ | عدّادات كل الجداول (projects 1 · tasks 6 · notes 2 · attachments 1 …)، تنزيل JSON كامل، تصدير سجلات CSV، واستعادة انتقائية لجدول واحد بمنع التكرار |
| 45 | مزامنة | ✅ | لوحة حالة: اتصال، آخر مزامنة، طلبات معلّقة، عدد صفوف لكل جدول + زر مزامنة فوري |

**إصلاحات بصرية (طلب الوالد):** نص حالة الوكيل بقى «مفعل» بدل «مفتعل»، ومساحة سفلية 170px على الموبايل في كل الصفحات — اتأكدت على 390 إن الفوتر والخلاصات مش بيتقطعوا تحت شريط التنقل.

**باج اتصلح:** `audit_logs` مكانتش محمّلة في الكاش فالسجل كان بيظهر فاضي؛ اتضافت لـALL_TABLES (v3.5.2). وفحوصات RLS كانت بتقرأ عمود `id` غير موجود في بعض الجداول فكانت بتعدّي غلط — اتصلحت (v3.5.1).

## المحور العاشر — المنصة والتخصيص (البنود 46-50) — v3.6.1
| # | البند | الحالة | إزاي اتاختبر |
|---|---|---|---|
| 46 | تخصيص الواجهة | ✅ | تغيير لون الواجهة (اتأكد: `--purple` بقى `#55d6a0`)، كثافة، حجم خط 13-18px، وإخفاء أي عنصر من القائمة — التفضيلات محفوظة على الجهاز |
| 47 | بنية إضافات | ✅ | 3 إضافات مسجّلة في جدول plugins، تفعيل/إيقاف شغال (الاتأكد: الشارة بقت «مفعل») — كل إضافة وحدة JS مستقلة |
| 48 | مركز تكاملات | ✅ | 6 كروت (OpenAI/Gemini/OpenRouter/Supabase/التخزين/API) بحالة كل واحد من مزودي الحساب الفعليين |
| 49 | API داخلي | ✅ | زر اختبار `rpc/api_overview` رجع بيانات حقيقية (`tasks_open: 5`, `notes: 2`) + جدول الدوال ومثال cURL |
| 50 | نظام تشغيل شخصي | ✅ | لوحة موحّدة: 5 مهام مفتوحة، 1 متأخرة، 2 مواعيد النهاردة، 0 قرارات مفتوحة، أولويات النهاردة، أهداف السنة، نسبة الإنجاز 17% |

**عرض التفاصيل بشكل بشري (طلب الوالد):** اتضافت دالة `humanize` مركزية: تفاصيل سجل التدقيق بقت «الحالة: من جديدة إلى مكتملة · تاريخ الإكمال: ٧/١٢/٢٠٢٦»، والحالات الإنجليزية بتترجم (تم/فشل/جزئي/مكتملة…)، وتفاصيل تشغيل الوكلاء كذلك.

**جولة تحقق شاملة على كل صفحات التطبيق (22 صفحة):** كلها بتفتح وبترندر محتوى، صفر صفحات فاضية، صفر أخطاء JS.


## إصلاح مسار الـAI — v3.6.5 (طلب الوالد)
- **المشكلة:** نداءات Gemini من حساب أمين بترجع 404 «الموديل مش موجود في v1beta أو مش بيدعم generateContent»، و`ai_interactions` بتسجّل out=0.
- **قراءة قائمة الموديلات الحقيقية:** أضفت action اسمه `models` جوّه دالة `amin-ai` (بدل دالة منفصلة اسمها ai-models — نفس السلوك وأقل سطح للتشفير): بيفك تشفير مفتاح المستخدم من `ai_provider_keys` (نفس AES-GCM)، ولجوجل بيقرأ `GET /v1beta/models?key=` ويفلتر الموديلات اللي بتدعم `generateContent` ويرجّع id + الاسم المعروض؛ ولـOpenAI/OpenRouter بيروح `/models`.
- **قائمة منسدلة في الإعدادات:** خانة الموديل بقت `<select>` بتتملى من الدالة + زر «تحديث القائمة»، وبتختار أول موديل فيه flash تلقائيًا لو مفيش اختيار.
- **fallback في `amin-ai`:** لو الموديل المحفوظ رجع 404 أو رسالة فيها not found / not supported / unsupported، الدالة بتقرأ قائمة الموديلات الحقيقية وتجرّب موديلات flash واحد ورا التاني، وبترجّع اسم الموديل اللي نجح فعلاً، وبتسجّل `ai_provider_error` في `audit_logs`.
- **الاختبار:** الدالة اتنشرت وبترد فعلاً من جوه التطبيق: بحساب الاختبار (ماعندهوش مفتاح جوجل) رجّعت «لا يوجد مزود محفوظ»، وOpenAI رجّع 401 «Incorrect API key…» وظهر في الواجهة كرسالة عربية «تعذر تحميل الموديلات: …». رابط جوجل نفسه بيرد 400 على مفتاح غير صالح (مش 404) يعني المسار صح.
- **غير متأكد:** ماشفتش قائمة موديلات جوجل الحقيقية ولا الـfallback وهو بينجح، لأن مفيش مفتاح جوجل صالح عندي — الدليل النهائي هي رسالة أمين الجاية في AMIN AI.
- **v3.6.6 — فلترة وترتيب الموديلات:** القائمة بقت تستبعد الموديلات اللي مش للدردشة (أي id فيه tts أو image أو imagen أو embedding/embed أو aqa أو audio أو live أو vision أو customtools أو learnlm)، والترتيب: `gemini-2.5-flash` ثم `gemini-flash-latest` ثم `gemini-2.0-flash` ثم أي flash ثم أي pro ثم أي موديل نصي. الاختيار التلقائي بياخد أول واحد في الترتيب، ولو الرد رجع «Multiturn chat is not enabled» أو «not supported for generateContent» بيجرّب اللي بعده (بحد أقصى 6 محاولات). الفلترة والترتيب بيحصلوا في الدالة نفسها فالقائمة المنسدلة بتعرض الموديلات النصية بس.
- ملاحظة: نسخة `functions-src/amin-ai.ts` في الريبو اتزامنت مع النسخة المنشورة.

- **v3.6.7 — إصلاح `lastErr is not defined` + selftest:** السبب إن تعديل v3.6.6 شال سطر تعريف `let lastErr` وهو بيستبدل بلوك الموديلات، فالدالة كانت بترمي ReferenceError جوه فرع جوجل. اتصلح بنقل حلقة الـfallback كاملة لدالة `geminiChat` بتعريف صح للمتغير. وأضفت action اسمه `selftest` جوه الدالة بيشغّل نفس الكود على قائمة موديلات وهمية وردود مزيّفة (404 مرتين ثم 200) وبيرجّع pass/order/calls/winner.
  - **اتشغّل قبل النشر محليًا:** node مع type stripping وDeno stub → `pass:true`، الترتيب `gemini-2.5-flash` ← `gemini-flash-latest` ← `gemini-2.5-pro`، والـfallback جرّب tts ثم 2.5-flash ونجح على `gemini-flash-latest`.
  - **واتشغّل بعد النشر** من جوه التطبيق بنفس النتيجة `pass:true`، واتأكدت إن الملف المنشور مطابق للملف المختبر بالـsha256.
  - **قاعدة من هنا ورايح:** أي تعديل على `amin-ai` لازم يعدي على تشغيل حقيقي (selftest محلي + بعد النشر) قبل ما أقول إنه خلص.

- **v3.6.8 — إعادة محاولة على الازدحام ورسالة عربية واضحة:** في `geminiChat` بقى فيه 3 محاولات على نفس الموديل لو الحالة 429/500/502/503/504 بتأخير متزايد (800ms ثم 2000ms)، وبعدها ينتقل للموديل اللي بعده في القائمة المرتبة. ولو كل المحاولات فشلت بسبب ازدحام (مش خطأ إعداد) الرسالة للمستخدم بقت «جوجل مشغولة دلوقتي، جرب بعد لحظات» بحالة 503 ومن غير نص إنجليزي خام، و`chat()` بترجّع `busy: true`.
  - **selftest بقى 3 حالات:** (A) 404 على موديلين ثم نجاح على التالت، (B) 503 مرتين ثم 200 على نفس الموديل وبيتأكد إن عدد المحاولات 3 على نفس الموديل، (C) ازدحام كامل وبيتأكد إن الرسالة عربية وإن `busy=true`.
  - **اتشغّل محليًا بـnode:** `pass:true` وfallbackPass/retryPass/busyPass كلهم true. **وبعد النشر من جوه التطبيق:** نفس النتيجة `pass:true`. والملف المنشور مطابق للملف المختبر (cp من المنشور للريبو).

## الحالة النهائية للبناء
- النسخة المنشورة: **v3.6.8** على https://amin-platform-agent.github.io
- المحاور 1-10 كلها منشورة ومتختبرة، والبنود 50/50 لها كود شغال.
- **المتبقي قبل رسالة التسليم النهائية:**
  1. مسارات «توليد نص بالـAI» (تحليل ذكي، أوامر عربية، بحث دلالي، وكلاء) متأكدة بالكود والبيانات لكن غير متأكدة برد نموذج حقيقي — مفتاح OpenAI في حساب الاختبار مرفوض، وحساب أمين عنده gemini/gemini-2.0-flash جاهز لكني مش بدخل بحسابه. من v3.6.5 بقى فيه قراءة قائمة الموديلات + fallback تلقائي، والدليل النهائي رسالة أمين الجاية.
  2. المصادقة الثنائية جاهزة لكن ماتفعّلتش على حساب الاختبار عن قصد.
  3. تنظيف صفوف الاختبار (في **حساب الاختبار** فقط — حساب أمين مالمستهوش).

## 2026-12-07 23:50 — إصلاح مسار Gemini الحقيقي (amin-ai v23)

- سبب فشل المحادثة الحقيقية: الخطة كانت تجرب موديل المفتاح المحفوظ `gemini-2.0-flash` (لم يعد موجودًا) ثم موديلات flash المزدحمة، فيستهلك الميزانية قبل الوصول إلى `gemini-3.5-flash-lite` الذي يرد فعليًا.
- التعديلات المنشورة في `amin-ai` (v23): حد زمني لكل محاولة حسب حالة الموديل (الموديل المحفوظ غير الموجود في قائمة Google: محاولة واحدة 1.2s)، تخطي الموديل عند انتهاء المهلة بدل إعادة المحاولة عليه، ميزانية إجمالية 14s، ورسالة عربية منفصلة للمهلة «المزود بطيء في الرد، جرب تاني» بدل رسالة الازدحام.
- تم التحقق فعليًا من المسار الحقيقي داخل التطبيق: سؤال في «محادثة» رجع ردًا عربيًا حقيقيًا من Google («القاهرة هي عاصمة جمهورية مصر العربية…»).
- selftest عبر الدالة المنشورة: `pass:true` (5 حالات). الموديل الخاطئ يرجع JSON بخطأ Google الحقيقي (404). الرسالة الفارغة ترجع JSON عربي (400).
- **اتحل في v3.7.0 / amin-ai v25:** «تحليل ذكي» بقى شغال — مسار JSON منفصل على موديل lite بمهلة 24 ثانية وموديل بديل واحد، واتأكد فعليًا: تحليل عربي كامل (ملاحظات + اقتراحات + أولويات اليوم) في 4 ثواني. «أوامر» اتأكدت كمان: أمر «أضف مهمة اسمها تجربة الأوامر» اتحوّل لعملية معروضة للمراجعة، وبعد «تأكيد التنفيذ» ظهر «مهمة أُضيفت».
- **الوكلاء:** تهيئة 4 وكلاء + تشغيل «وكيل المهام» رجّع رد نموذج حقيقي بالعربي.
- **بند 23 اتأكد (2026-12-08 00:00):** رفع فعلي لملف نصي على Storage بجلسة المستخدم + صف attachments، والتحليل رجّع ملخص عربي واتحفظ في documents بأهمية 4 — اتأكد باستعلام بعد التحليل.
- **بند 24 اتأكد:** وسوم مولّدة فعليًا: المنصة، إطلاق، أمان، تسويق — محفوظة على المستند والملف.
- **بند 40 — تحقق نهائي (v3.7.1):** تشغيل كامل جديد للمنسّق أنتج 5 صفوف في agent_runs كلها `done` (research/project/task/document + orchestrator). الصف اللي كان `running` قبل كده كان بسبب إغلاق الصفحة في نص التشغيل. اتضافت حماية: أي تشغيل فاضل `running` أكتر من 10 دقايق بيتحول `error` مع سبب عربي عند فتح صفحة الوكلاء (اتأكدت بصف تجربة قديم).
- **بند 40 اتأكد:** المنسّق نفّذ هدف «خطة إطلاق منتج جديد» ووزّع خطوات على وكيل المشاريع والمستندات والبحث والمهام، وصف تشغيله done وكل خطوة مسجلة في agent_runs. (آخر خطوة وكيل المهام كانت بحالة running لحظة القراءة.)
- **التنظيف:** اتحذف الملف والصفوف والوكلاء و3 مهام تجربة، وحساب الاختبار بقى صفر مفاتيح، وحساب أمين ما اتلمسش.
- **حساب أمين نضيف:** استعلام على القاعدة — 0 مهام/مشاريع فيها كلمة تجربة، مفتاحه واحد فقط، ومفيش أي نداء AI جديد على حسابه بعد 21:35 UTC. حساب الاختبار بقى بدون مفاتيح ولا بيانات تجربة.

## 2026-12-12 — v3.8: تذكيرات الموبايل + قراءة PDF/Word + شريط الأوامر

### 1) إشعارات الموبايل (Web Push)
- جدولين جديدين: `push_subscriptions` (RLS: كل مستخدم يشوف/يضيف/يحذف اشتراكاته بس — اتأكد بالاختبار) و`push_log` (تكرار منع التكرار، service role فقط).
- دالة Edge جديدة `push-reminders` (v1): بتحسب المهام المتأخرة والمستحقة النهاردة والمواعيد خلال ساعة والمتابعات المستحقة بتوقيت القاهرة، وتبعت Web Push، وفيها وضع `test` لصاحب الجلسة بس.
- مفاتيح VAPID متولدة ومحفوظة كـsecrets على الخادم (المفتاح الخاص ما اتقراش ولا هيتقرا)، ومفتاح عام مدمج في الواجهة.
- جدولة كل 5 دقايق عبر `pg_cron` + `pg_net` (job: amin-push-reminders) بتنادي الدالة بسر `x-cron-secret`.
- واجهة: زرار 🔔 في الشريط العلوي + تاب «الإشعارات» في الأمان والبيانات (تفعيل/إيقاف + إشعار تجريبي + شرح آيفون).
- **اللي اتحقق:** الدالة بترفض بدون السر (401) وبترد 200 بالسر، مسار الإرسال بيوصل لمكتبة web-push وبيرجع أخطاء المفاتيح الغلط، الاشتراك بيتسجل في القاعدة بقواعد RLS صح، والكود كله سليم syntax.
- **اللي محتاج جهاز حقيقي:** إذن الإشعارات في البراوزر السحابي مرفوض (denied) فمش ممكن أجرّب استلام إشعار فعلي من هنا — محتاج أمين يدوس «السماح» مرة واحدة على موبايله.

### 2) قراءة PDF وWord
- `extractText` بقى بيفك PDF عبر pdf.js وWord (docx) عبر mammoth من CDN مجاني، بحد 25 صفحة/20000 حرف.
- **اتأكد فعليًا:** رفعت PDF عربي وDOCX حقيقيين، والتحليل رجّع ملخص عربي ووسوم لكل واحد (مثال PDF: «تأجيل الإصدار أسبوعين لاستكمال اختبارات الأمان حتى منتصف فبراير…» + وسوم تطوير/أمان/تسويق/اجتماع).
- رسالة واضحة لو الملف سكانر أو .doc قديم.

### 3) شريط الأوامر Ctrl/Cmd+K
- ملف جديد `js/amin-cmdk.js`: فتح بCtrl+K أو زرار ⌘K، تنقّل بين الصفحات، إضافة سريعة (مهمة/مشروع/متابعة/فكرة)، تحديث البيانات، وبحث فوري في المهام/المشاريع/الملاحظات + «ابحث في كل حاجة».
- أسهم للتنقل، Enter للتنفيذ، Esc للإغلاق، وبيشتغل باللمس من الزرار.

## 2026-12-12 (مساءً) — v3.9: الهيكل الجديد للموقع حسب طلب أمين

الشكل الجديد: ٨ صفحات أساسية في القائمة، وأي صفحة تانية تحت «التطوير».

1. **الرئيسية** (جديدة): تعريف مختصر + أرقامك (مهام مفتوحة/متأخرة/أفكار/حاجات في ذكرني) + كروت لكل صفحة + مركز المواعيد.
2. **المهام**: الصفحة الموجودة زي ما هي (إضافة/متابعة/استحقاق).
3. **ذكرني** (جديدة): CRUD كامل على `memory_entries` (معلومة/تفضيل/تاريخ/تاني) + بحث فوري + تعديل/أرشفة/حذف.
4. **الأفكار**: أُعيد بناؤها بكروت + زر «✨ طوّرها بالـAI» بيرجع ملخص وخطوات ومخاطر، وزر «حوّلها لمهام» بينشئ المهام ويحوّل حالة الفكرة لـ converted.
5. **التقويم**: بيظلل الأيام اللي فيها أي حاجة، ونقط ملوّنة لكل نوع (مهمة/موعد/متابعة) + المواعيد بقت داخلة في التقويم.
6. **الإيميلات**: صفحة المستخدمين الموجودة (لصاحب الحساب فقط) — إعادة تسمية في القائمة.
7. **الإعدادات** (جديدة): لون الموقع (٥ ألوان)، حجم الخط 13–19، الكثافة، الصورة الشخصية (رفع على التخزين + رابط موقّع)، الاسم الظاهر (user_metadata)، تغيير البريد، تغيير كلمة السر.
8. **التطوير** (جديدة): مركز بكل الأدوات الباقية (٢٤ أداة) بكروت.

- القائمة الجانبية والسفلية بقت تعرض الـ٨ الأساسيين بس بالترتيب، والباقي من «التطوير».
- **الاختبار:** ٢٥ صفحة كلها بتترسم بدون أخطاء JS ولا [object Object] ولا undefined؛ جربت إنشاء فكرة + تطويرها بالـAI (٤ خطوات) + تحويلها لمهام (٤ مهام اتعملت واتمسحت بعدها)؛ ذكرني (إضافة + بحث + حذف)؛ الإعدادات (لون، حجم خط، اسم ظاهر) واتأكدت إنها بتتطبق وبتتحفظ.
- **ملاحظة:** صفحة «الإيميلات» للمالك فقط (زي ما كانت)، فما اتعملهاش اختبار من حساب الاختبار لأنه مش مالك.
