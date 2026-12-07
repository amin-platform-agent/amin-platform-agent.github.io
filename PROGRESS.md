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

## Blocked / needs the user
- **His saved OpenAI key is rejected by OpenAI**: `Incorrect API key provided: sk-77ba3…5b2c`. Every AI call fails with that. He must paste a valid key again in إعدادات AI (the app never shows keys, and the key never reaches the browser). Alternative free route: a Gemini API key (Google AI Studio free tier) or an OpenRouter free model key — both are supported by the same screen.
- Nothing else is blocked; the rest of the roadmap uses only free/no-account routes.
