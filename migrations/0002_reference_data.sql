-- Built-in data every database needs. No customer or demo data.
--
-- PLAN VALUES ARE PLACEHOLDERS taken from the demo billing screen (open question Q1): prices and limits
-- must be confirmed after real cost tests before anyone is billed. Member limits and the internal cost
-- ceilings are assumptions. Internal values are never shown to customers.
INSERT INTO plans (id, name, price_cents, limits, internal, status, sort) VALUES
  ('starter', 'Starter', 4900,
   '{"websites":2,"activePrompts":40,"members":3,"aiRequests":600,"minFrequency":"weekly","retentionMonths":3}',
   '{"aiCostCeilingMicros":25000000}', 'available', 1),
  ('growth', 'Growth', 14900,
   '{"websites":5,"activePrompts":150,"members":10,"aiRequests":2400,"minFrequency":"daily","retentionMonths":12}',
   '{"aiCostCeilingMicros":100000000}', 'available', 2),
  ('agency', 'Agency', 39900,
   '{"websites":15,"activePrompts":600,"members":25,"aiRequests":9600,"minFrequency":"daily","retentionMonths":24}',
   '{"aiCostCeilingMicros":400000000}', 'available', 3);
--> statement-breakpoint
-- Only OpenAI at launch.
INSERT INTO ai_providers (id, label, status) VALUES ('openai', 'OpenAI', 'enabled');
--> statement-breakpoint
-- The model is chosen after cost tests; until then it is empty and runs must be refused.
INSERT INTO ai_channels (id, provider_id, display_label, api_label, model, search_mode, supports_citations, status, sort) VALUES
  ('chn_openai_web_search', 'openai', 'OpenAI API · web search', 'Responses API', NULL, 'web_grounded_required', 1, 'enabled', 1),
  ('chn_openai_model_only', 'openai', 'OpenAI API · model only', 'Responses API', NULL, 'model_only', 0, 'enabled', 2);
