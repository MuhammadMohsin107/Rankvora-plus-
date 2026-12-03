CREATE TABLE `auth_accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`account_id` text NOT NULL,
	`provider_id` text NOT NULL,
	`access_token` text,
	`refresh_token` text,
	`id_token` text,
	`access_token_expires_at` integer,
	`refresh_token_expires_at` integer,
	`scope` text,
	`password` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `auth_accounts_user_idx` ON `auth_accounts` (`user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `auth_accounts_provider_account_uq` ON `auth_accounts` (`provider_id`,`account_id`);--> statement-breakpoint
CREATE TABLE `auth_rate_limits` (
	`id` text PRIMARY KEY NOT NULL,
	`key` text NOT NULL,
	`count` integer NOT NULL,
	`last_request` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `auth_rate_limits_key_unique` ON `auth_rate_limits` (`key`);--> statement-breakpoint
CREATE TABLE `auth_two_factors` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`secret` text NOT NULL,
	`backup_codes` text NOT NULL,
	`verified` integer DEFAULT true,
	`failed_verification_count` integer DEFAULT 0,
	`locked_until` integer,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `auth_two_factors_user_idx` ON `auth_two_factors` (`user_id`);--> statement-breakpoint
CREATE INDEX `auth_two_factors_secret_idx` ON `auth_two_factors` (`secret`);--> statement-breakpoint
CREATE TABLE `auth_verifications` (
	`id` text PRIMARY KEY NOT NULL,
	`identifier` text NOT NULL,
	`value` text NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `auth_verifications_identifier_idx` ON `auth_verifications` (`identifier`);--> statement-breakpoint
CREATE TABLE `user_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`token` text NOT NULL,
	`expires_at` integer NOT NULL,
	`ip_address` text,
	`user_agent` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `user_sessions_token_unique` ON `user_sessions` (`token`);--> statement-breakpoint
CREATE INDEX `user_sessions_user_idx` ON `user_sessions` (`user_id`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`email_verified` integer DEFAULT false NOT NULL,
	`image` text,
	`two_factor_enabled` integer DEFAULT false NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	CONSTRAINT "users_status_check" CHECK(status in ('active', 'suspended'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);--> statement-breakpoint
CREATE TABLE `invitations` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`email` text NOT NULL,
	`role` text NOT NULL,
	`token_hash` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`invited_by_user_id` text NOT NULL,
	`expires_at` integer NOT NULL,
	`responded_at` integer,
	`responded_by_user_id` text,
	`delivery_status` text DEFAULT 'pending' NOT NULL,
	`delivery_error` text,
	`send_count` integer DEFAULT 0 NOT NULL,
	`last_sent_at` integer,
	`change_id` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "invitations_role_check" CHECK(role in ('owner', 'admin', 'editor', 'auditor', 'viewer')),
	CONSTRAINT "invitations_status_check" CHECK(status in ('pending', 'accepted', 'rejected', 'revoked', 'expired')),
	CONSTRAINT "invitations_delivery_check" CHECK(delivery_status in ('pending', 'sent', 'failed'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `invitations_token_hash_unique` ON `invitations` (`token_hash`);--> statement-breakpoint
CREATE UNIQUE INDEX `invitations_one_pending_uq` ON `invitations` (`organization_id`,`email`) WHERE status = 'pending';--> statement-breakpoint
CREATE INDEX `invitations_org_idx` ON `invitations` (`organization_id`,`status`);--> statement-breakpoint
CREATE INDEX `invitations_recipient_sends_idx` ON `invitations` (`email`,`last_sent_at`);--> statement-breakpoint
CREATE INDEX `invitations_sender_sends_idx` ON `invitations` (`invited_by_user_id`,`last_sent_at`);--> statement-breakpoint
CREATE TABLE `organization_members` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`user_id` text NOT NULL,
	`role` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`deactivated_at` integer,
	`change_id` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "organization_members_role_check" CHECK(role in ('owner', 'admin', 'editor', 'auditor', 'viewer')),
	CONSTRAINT "organization_members_status_check" CHECK(status in ('active', 'deactivated'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `organization_members_org_user_uq` ON `organization_members` (`organization_id`,`user_id`);--> statement-breakpoint
CREATE INDEX `organization_members_user_idx` ON `organization_members` (`user_id`,`status`);--> statement-breakpoint
CREATE TABLE `organizations` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`slug` text NOT NULL,
	`timezone` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`created_by_user_id` text NOT NULL,
	`suspended_at` integer,
	`suspended_reason` text,
	`deleted_at` integer,
	`version` integer DEFAULT 1 NOT NULL,
	`change_id` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	CONSTRAINT "organizations_status_check" CHECK(status in ('active', 'suspended', 'deleted'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `organizations_slug_unique` ON `organizations` (`slug`);--> statement-breakpoint
CREATE TABLE `domain_checks` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`website_id` text NOT NULL,
	`domain_id` text NOT NULL,
	`https_ok` integer NOT NULL,
	`http_upgrades` integer,
	`final_url` text,
	`final_status` integer,
	`leaves_website` integer,
	`redirects` text NOT NULL,
	`error_code` text,
	`checked_by_user_id` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`domain_id`,`website_id`,`organization_id`) REFERENCES `website_domains`(`id`,`website_id`,`organization_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `domain_checks_domain_idx` ON `domain_checks` (`domain_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `domain_verifications` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`website_id` text NOT NULL,
	`domain_id` text NOT NULL,
	`method` text NOT NULL,
	`record_name` text NOT NULL,
	`record_value` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`last_checked_at` integer,
	`last_error_code` text,
	`verified_at` integer,
	`expires_at` integer NOT NULL,
	`created_by_user_id` text NOT NULL,
	`change_id` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`domain_id`,`website_id`,`organization_id`) REFERENCES `website_domains`(`id`,`website_id`,`organization_id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "domain_verifications_status_check" CHECK(status in ('pending', 'verified', 'expired', 'superseded')),
	CONSTRAINT "domain_verifications_method_check" CHECK(method in ('dns_txt'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `domain_verifications_one_pending_uq` ON `domain_verifications` (`domain_id`) WHERE status = 'pending';--> statement-breakpoint
CREATE INDEX `domain_verifications_domain_idx` ON `domain_verifications` (`domain_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `website_domains` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`website_id` text NOT NULL,
	`host` text NOT NULL,
	`kind` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`verification_status` text DEFAULT 'unverified' NOT NULL,
	`verified_at` integer,
	`created_by_user_id` text NOT NULL,
	`retired_at` integer,
	`retired_reason` text,
	`change_id` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`website_id`,`organization_id`) REFERENCES `websites`(`id`,`organization_id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "website_domains_kind_check" CHECK(kind in ('canonical', 'alias', 'redirect')),
	CONSTRAINT "website_domains_status_check" CHECK(status in ('active', 'retired')),
	CONSTRAINT "website_domains_verification_check" CHECK(verification_status in ('unverified', 'pending', 'verified'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `website_domains_id_website_org_uq` ON `website_domains` (`id`,`website_id`,`organization_id`);--> statement-breakpoint
CREATE INDEX `website_domains_website_idx` ON `website_domains` (`website_id`,`status`);--> statement-breakpoint
CREATE UNIQUE INDEX `website_domains_one_canonical_uq` ON `website_domains` (`website_id`) WHERE kind = 'canonical' and status = 'active';--> statement-breakpoint
CREATE UNIQUE INDEX `website_domains_org_host_uq` ON `website_domains` (`organization_id`,`host`) WHERE status = 'active';--> statement-breakpoint
CREATE UNIQUE INDEX `website_domains_verified_host_uq` ON `website_domains` (`host`) WHERE status = 'active' and verification_status = 'verified';--> statement-breakpoint
CREATE TABLE `websites` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`name` text NOT NULL,
	`site_type` text NOT NULL,
	`business_category` text,
	`business_description` text,
	`market` text NOT NULL,
	`language` text NOT NULL,
	`timezone` text NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`status_before_archive` text,
	`created_by_user_id` text NOT NULL,
	`activated_at` integer,
	`paused_at` integer,
	`archived_at` integer,
	`removed_at` integer,
	`version` integer DEFAULT 1 NOT NULL,
	`change_id` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "websites_status_check" CHECK(status in ('draft', 'active', 'paused', 'archived', 'removed')),
	CONSTRAINT "websites_site_type_check" CHECK(site_type in ('shopify', 'woocommerce', 'wordpress', 'webflow', 'wix', 'squarespace', 'custom', 'manual'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `websites_id_org_uq` ON `websites` (`id`,`organization_id`);--> statement-breakpoint
CREATE INDEX `websites_org_status_idx` ON `websites` (`organization_id`,`status`);--> statement-breakpoint
CREATE TABLE `brand_fact_sources` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`website_id` text NOT NULL,
	`fact_id` text NOT NULL,
	`url` text NOT NULL,
	`title` text,
	`note` text,
	`added_by_user_id` text NOT NULL,
	`removed_at` integer,
	`change_id` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`fact_id`,`website_id`,`organization_id`) REFERENCES `brand_facts`(`id`,`website_id`,`organization_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `brand_fact_sources_url_uq` ON `brand_fact_sources` (`fact_id`,`url`) WHERE removed_at is null;--> statement-breakpoint
CREATE TABLE `brand_fact_versions` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`website_id` text NOT NULL,
	`fact_id` text NOT NULL,
	`version` integer NOT NULL,
	`label` text NOT NULL,
	`value` text NOT NULL,
	`status` text NOT NULL,
	`verification_basis` text,
	`note` text,
	`changed_by_user_id` text NOT NULL,
	`changed_by_name` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`fact_id`,`website_id`,`organization_id`) REFERENCES `brand_facts`(`id`,`website_id`,`organization_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `brand_fact_versions_number_uq` ON `brand_fact_versions` (`fact_id`,`version`);--> statement-breakpoint
CREATE TABLE `brand_facts` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`website_id` text NOT NULL,
	`kind` text NOT NULL,
	`product_id` text,
	`label` text NOT NULL,
	`value` text NOT NULL,
	`status` text DEFAULT 'unverified' NOT NULL,
	`origin` text NOT NULL,
	`verification_basis` text,
	`last_verified_at` integer,
	`last_verified_by_name` text,
	`removed_at` integer,
	`version` integer DEFAULT 1 NOT NULL,
	`created_by_user_id` text NOT NULL,
	`change_id` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`website_id`,`organization_id`) REFERENCES `websites`(`id`,`organization_id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`product_id`,`website_id`,`organization_id`) REFERENCES `products_services`(`id`,`website_id`,`organization_id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "brand_facts_kind_check" CHECK(kind in ('business', 'product', 'faq')),
	CONSTRAINT "brand_facts_status_check" CHECK(status in ('unverified', 'verified', 'contradicted', 'outdated', 'needs_review')),
	CONSTRAINT "brand_facts_origin_check" CHECK(origin in ('owner', 'website', 'imported', 'generated')),
	CONSTRAINT "brand_facts_basis_check" CHECK((status = 'verified') = (verification_basis is not null))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `brand_facts_id_website_org_uq` ON `brand_facts` (`id`,`website_id`,`organization_id`);--> statement-breakpoint
CREATE INDEX `brand_facts_website_idx` ON `brand_facts` (`website_id`,`removed_at`,`kind`);--> statement-breakpoint
CREATE TABLE `brand_profile_versions` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`website_id` text NOT NULL,
	`version` integer NOT NULL,
	`official_name` text NOT NULL,
	`display_names` text NOT NULL,
	`aliases` text NOT NULL,
	`abbreviations` text NOT NULL,
	`description` text,
	`target_audience` text,
	`differentiators` text NOT NULL,
	`voice` text,
	`content_summary` text,
	`change_note` text,
	`created_by_user_id` text NOT NULL,
	`created_by_name` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`website_id`,`organization_id`) REFERENCES `websites`(`id`,`organization_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `brand_profile_versions_number_uq` ON `brand_profile_versions` (`website_id`,`version`);--> statement-breakpoint
CREATE TABLE `website_source_pages` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`website_id` text NOT NULL,
	`url` text NOT NULL,
	`title` text NOT NULL,
	`page_type` text NOT NULL,
	`confirmed` integer DEFAULT false NOT NULL,
	`added_by_user_id` text NOT NULL,
	`removed_at` integer,
	`change_id` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`website_id`,`organization_id`) REFERENCES `websites`(`id`,`organization_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `website_source_pages_url_uq` ON `website_source_pages` (`website_id`,`url`) WHERE removed_at is null;--> statement-breakpoint
CREATE TABLE `competitor_domains` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`website_id` text NOT NULL,
	`competitor_id` text NOT NULL,
	`host` text NOT NULL,
	`removed_at` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`competitor_id`,`website_id`,`organization_id`) REFERENCES `competitors`(`id`,`website_id`,`organization_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `competitor_domains_host_uq` ON `competitor_domains` (`website_id`,`host`) WHERE removed_at is null;--> statement-breakpoint
CREATE INDEX `competitor_domains_competitor_idx` ON `competitor_domains` (`competitor_id`,`removed_at`);--> statement-breakpoint
CREATE TABLE `competitor_revisions` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`website_id` text NOT NULL,
	`competitor_id` text NOT NULL,
	`version` integer NOT NULL,
	`action` text NOT NULL,
	`snapshot` text NOT NULL,
	`changed_by_user_id` text NOT NULL,
	`changed_by_name` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`competitor_id`,`website_id`,`organization_id`) REFERENCES `competitors`(`id`,`website_id`,`organization_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `competitor_revisions_number_uq` ON `competitor_revisions` (`competitor_id`,`version`);--> statement-breakpoint
CREATE TABLE `competitors` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`website_id` text NOT NULL,
	`name` text NOT NULL,
	`name_key` text NOT NULL,
	`aliases` text NOT NULL,
	`market` text,
	`business_category` text,
	`status` text NOT NULL,
	`source` text NOT NULL,
	`evidence` text,
	`evidence_url` text,
	`confirmed_at` integer,
	`confirmed_by_name` text,
	`removed_at` integer,
	`version` integer DEFAULT 1 NOT NULL,
	`created_by_user_id` text NOT NULL,
	`change_id` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`website_id`,`organization_id`) REFERENCES `websites`(`id`,`organization_id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "competitors_status_check" CHECK(status in ('suggested', 'confirmed', 'archived')),
	CONSTRAINT "competitors_source_check" CHECK(source in ('owner', 'suggestion', 'imported'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `competitors_id_website_org_uq` ON `competitors` (`id`,`website_id`,`organization_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `competitors_name_uq` ON `competitors` (`website_id`,`name_key`) WHERE removed_at is null;--> statement-breakpoint
CREATE INDEX `competitors_website_idx` ON `competitors` (`website_id`,`removed_at`,`status`);--> statement-breakpoint
CREATE TABLE `product_service_versions` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`website_id` text NOT NULL,
	`product_id` text NOT NULL,
	`version` integer NOT NULL,
	`action` text NOT NULL,
	`snapshot` text NOT NULL,
	`changed_by_user_id` text NOT NULL,
	`changed_by_name` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`product_id`,`website_id`,`organization_id`) REFERENCES `products_services`(`id`,`website_id`,`organization_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `product_service_versions_number_uq` ON `product_service_versions` (`product_id`,`version`);--> statement-breakpoint
CREATE TABLE `products_services` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`website_id` text NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`category` text,
	`description` text,
	`attributes` text NOT NULL,
	`urls` text NOT NULL,
	`price_amount` text,
	`currency` text,
	`availability` text,
	`source` text NOT NULL,
	`source_url` text,
	`status` text DEFAULT 'active' NOT NULL,
	`removed_at` integer,
	`version` integer DEFAULT 1 NOT NULL,
	`created_by_user_id` text NOT NULL,
	`change_id` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`website_id`,`organization_id`) REFERENCES `websites`(`id`,`organization_id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "products_services_kind_check" CHECK(kind in ('product', 'service', 'other')),
	CONSTRAINT "products_services_status_check" CHECK(status in ('active', 'archived')),
	CONSTRAINT "products_services_source_check" CHECK(source in ('owner', 'website', 'imported')),
	CONSTRAINT "products_services_price_check" CHECK((price_amount is null) = (currency is null))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `products_services_id_website_org_uq` ON `products_services` (`id`,`website_id`,`organization_id`);--> statement-breakpoint
CREATE INDEX `products_services_website_idx` ON `products_services` (`website_id`,`removed_at`,`status`);--> statement-breakpoint
CREATE TABLE `prompt_groups` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`website_id` text NOT NULL,
	`name` text NOT NULL,
	`name_key` text NOT NULL,
	`removed_at` integer,
	`version` integer DEFAULT 1 NOT NULL,
	`created_by_user_id` text NOT NULL,
	`change_id` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`website_id`,`organization_id`) REFERENCES `websites`(`id`,`organization_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `prompt_groups_id_website_org_uq` ON `prompt_groups` (`id`,`website_id`,`organization_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `prompt_groups_name_uq` ON `prompt_groups` (`website_id`,`name_key`) WHERE removed_at is null;--> statement-breakpoint
CREATE TABLE `prompt_products` (
	`prompt_id` text NOT NULL,
	`product_id` text NOT NULL,
	`organization_id` text NOT NULL,
	`website_id` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`prompt_id`,`website_id`,`organization_id`) REFERENCES `prompts`(`id`,`website_id`,`organization_id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`product_id`,`website_id`,`organization_id`) REFERENCES `products_services`(`id`,`website_id`,`organization_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `prompt_products_uq` ON `prompt_products` (`prompt_id`,`product_id`);--> statement-breakpoint
CREATE TABLE `prompt_versions` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`website_id` text NOT NULL,
	`prompt_id` text NOT NULL,
	`version` integer NOT NULL,
	`text` text NOT NULL,
	`change_note` text,
	`created_by_user_id` text NOT NULL,
	`created_by_name` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`prompt_id`,`website_id`,`organization_id`) REFERENCES `prompts`(`id`,`website_id`,`organization_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `prompt_versions_number_uq` ON `prompt_versions` (`prompt_id`,`version`);--> statement-breakpoint
CREATE UNIQUE INDEX `prompt_versions_id_prompt_uq` ON `prompt_versions` (`id`,`prompt_id`);--> statement-breakpoint
CREATE TABLE `prompts` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`website_id` text NOT NULL,
	`group_id` text,
	`intent` text NOT NULL,
	`topic` text,
	`scope` text NOT NULL,
	`is_core` integer DEFAULT false NOT NULL,
	`source` text NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`market` text NOT NULL,
	`language` text NOT NULL,
	`current_version` integer NOT NULL,
	`text` text NOT NULL,
	`match_key_strict` text NOT NULL,
	`match_key_loose` text NOT NULL,
	`search_key` text NOT NULL,
	`normalizer_version` integer NOT NULL,
	`archived_at` integer,
	`version` integer DEFAULT 1 NOT NULL,
	`created_by_user_id` text NOT NULL,
	`created_by_name` text NOT NULL,
	`change_id` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`website_id`,`organization_id`) REFERENCES `websites`(`id`,`organization_id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`group_id`,`website_id`,`organization_id`) REFERENCES `prompt_groups`(`id`,`website_id`,`organization_id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "prompts_intent_check" CHECK(intent in ('discovery', 'recommendation', 'comparison', 'alternative', 'product_service', 'local_market', 'informational')),
	CONSTRAINT "prompts_scope_check" CHECK(scope in ('audit', 'monitoring', 'both')),
	CONSTRAINT "prompts_status_check" CHECK(status in ('draft', 'active', 'paused', 'archived')),
	CONSTRAINT "prompts_source_check" CHECK(source in ('manual', 'ai_generated', 'imported', 'research_derived', 'template'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `prompts_id_website_org_uq` ON `prompts` (`id`,`website_id`,`organization_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `prompts_wording_uq` ON `prompts` (`website_id`,`market`,`language`,`match_key_strict`) WHERE status <> 'archived';--> statement-breakpoint
CREATE INDEX `prompts_loose_idx` ON `prompts` (`website_id`,`match_key_loose`);--> statement-breakpoint
CREATE INDEX `prompts_website_idx` ON `prompts` (`website_id`,`status`,`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `prompts_group_idx` ON `prompts` (`website_id`,`group_id`);--> statement-breakpoint
CREATE INDEX `prompts_org_status_idx` ON `prompts` (`organization_id`,`status`);--> statement-breakpoint
CREATE TABLE `organization_entitlements` (
	`organization_id` text PRIMARY KEY NOT NULL,
	`max_websites` integer NOT NULL,
	`max_members` integer NOT NULL,
	`max_active_prompts` integer NOT NULL,
	`monthly_ai_requests` integer NOT NULL,
	`min_frequency` text NOT NULL,
	`retention_months` integer NOT NULL,
	`retention_effective_from` integer NOT NULL,
	`internal_cost_ceiling_micros` integer NOT NULL,
	`source` text DEFAULT 'plan' NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "entitlements_non_negative_check" CHECK(max_websites >= 0 and max_members >= 1 and max_active_prompts >= 0 and monthly_ai_requests >= 0 and retention_months >= 1 and internal_cost_ceiling_micros >= 0),
	CONSTRAINT "entitlements_frequency_check" CHECK(min_frequency in ('daily', 'weekly')),
	CONSTRAINT "entitlements_source_check" CHECK(source in ('plan', 'override'))
);
--> statement-breakpoint
CREATE TABLE `usage_ledger` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`website_id` text,
	`run_id` text,
	`job_id` text,
	`generation_id` text,
	`reservation_id` text,
	`metric` text NOT NULL,
	`quantity` integer NOT NULL,
	`provider` text NOT NULL,
	`channel_id` text,
	`period` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`reservation_id`) REFERENCES `usage_reservations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`website_id`,`organization_id`) REFERENCES `websites`(`id`,`organization_id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "usage_ledger_quantity_check" CHECK(quantity >= 0),
	CONSTRAINT "usage_ledger_metric_check" CHECK(metric in ('ai_request', 'search_call', 'ai_cost', 'analysis_cost'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `usage_ledger_job_uq` ON `usage_ledger` (`job_id`,`metric`) WHERE job_id is not null;--> statement-breakpoint
CREATE UNIQUE INDEX `usage_ledger_generation_uq` ON `usage_ledger` (`generation_id`,`metric`) WHERE generation_id is not null;--> statement-breakpoint
CREATE INDEX `usage_ledger_org_period_idx` ON `usage_ledger` (`organization_id`,`period`,`metric`);--> statement-breakpoint
CREATE TABLE `usage_reservations` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`website_id` text,
	`run_id` text,
	`generation_id` text,
	`metric` text NOT NULL,
	`quantity` integer NOT NULL,
	`consumed` integer DEFAULT 0 NOT NULL,
	`period` text NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`closed_at` integer,
	`change_id` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`website_id`,`organization_id`) REFERENCES `websites`(`id`,`organization_id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "usage_reservations_quantity_check" CHECK(quantity > 0 and consumed >= 0 and consumed <= quantity),
	CONSTRAINT "usage_reservations_metric_check" CHECK(metric in ('ai_request', 'ai_cost')),
	CONSTRAINT "usage_reservations_status_check" CHECK(status in ('open', 'closed'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `usage_reservations_run_uq` ON `usage_reservations` (`run_id`,`metric`) WHERE run_id is not null;--> statement-breakpoint
CREATE UNIQUE INDEX `usage_reservations_generation_uq` ON `usage_reservations` (`generation_id`,`metric`) WHERE generation_id is not null;--> statement-breakpoint
CREATE INDEX `usage_reservations_quota_idx` ON `usage_reservations` (`organization_id`,`metric`,`period`,`status`);--> statement-breakpoint
CREATE TABLE `invoices` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`number` text NOT NULL,
	`issued_on` text NOT NULL,
	`period_label` text NOT NULL,
	`description` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`currency` text DEFAULT 'USD' NOT NULL,
	`status` text NOT NULL,
	`note` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "invoices_status_check" CHECK(status in ('open', 'paid', 'failed', 'refunded', 'void'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `invoices_number_unique` ON `invoices` (`number`);--> statement-breakpoint
CREATE INDEX `invoices_org_idx` ON `invoices` (`organization_id`,`issued_on`);--> statement-breakpoint
CREATE TABLE `organization_subscriptions` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`plan_id` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`starts_at` integer NOT NULL,
	`ends_at` integer,
	`assigned_by` text NOT NULL,
	`note` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`plan_id`) REFERENCES `plans`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "subscriptions_status_check" CHECK(status in ('active', 'past_due', 'suspended', 'ended'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `subscriptions_one_current_uq` ON `organization_subscriptions` (`organization_id`) WHERE status <> 'ended';--> statement-breakpoint
CREATE TABLE `plan_change_requests` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`from_plan_id` text NOT NULL,
	`to_plan_id` text NOT NULL,
	`note` text,
	`status` text DEFAULT 'pending' NOT NULL,
	`requested_by_user_id` text NOT NULL,
	`requested_by_name` text NOT NULL,
	`decided_by_operator` text,
	`decision_note` text,
	`decided_at` integer,
	`effective_at` integer,
	`applied_at` integer,
	`version` integer DEFAULT 1 NOT NULL,
	`change_id` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`from_plan_id`) REFERENCES `plans`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`to_plan_id`) REFERENCES `plans`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "plan_change_requests_status_check" CHECK(status in ('pending', 'approved', 'rejected', 'cancelled', 'applied')),
	CONSTRAINT "plan_change_requests_note_check" CHECK(note is null or length(note) <= 500),
	CONSTRAINT "plan_change_requests_different_check" CHECK(from_plan_id <> to_plan_id)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `plan_change_requests_one_open_uq` ON `plan_change_requests` (`organization_id`) WHERE status in ('pending', 'approved');--> statement-breakpoint
CREATE INDEX `plan_change_requests_org_idx` ON `plan_change_requests` (`organization_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `plans` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`price_cents` integer NOT NULL,
	`limits` text NOT NULL,
	`internal` text NOT NULL,
	`status` text DEFAULT 'available' NOT NULL,
	`sort` integer NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	CONSTRAINT "plans_status_check" CHECK(status in ('available', 'retired')),
	CONSTRAINT "plans_json_check" CHECK(json_valid(limits) and json_valid(internal))
);
--> statement-breakpoint
CREATE TABLE `ai_channels` (
	`id` text PRIMARY KEY NOT NULL,
	`provider_id` text NOT NULL,
	`display_label` text NOT NULL,
	`api_label` text NOT NULL,
	`model` text,
	`search_mode` text NOT NULL,
	`supports_citations` integer NOT NULL,
	`status` text NOT NULL,
	`sort` integer NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`provider_id`) REFERENCES `ai_providers`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "ai_channels_search_mode_check" CHECK(search_mode in ('model_only', 'web_grounded_required')),
	CONSTRAINT "ai_channels_status_check" CHECK(status in ('enabled', 'disabled', 'retired')),
	CONSTRAINT "ai_channels_citation_check" CHECK(search_mode = 'web_grounded_required' or supports_citations = 0)
);
--> statement-breakpoint
CREATE TABLE `ai_providers` (
	`id` text PRIMARY KEY NOT NULL,
	`label` text NOT NULL,
	`status` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	CONSTRAINT "ai_providers_status_check" CHECK(status in ('enabled', 'disabled'))
);
--> statement-breakpoint
CREATE TABLE `website_channels` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`website_id` text NOT NULL,
	`channel_id` text NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`changed_at` integer NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`channel_id`) REFERENCES `ai_channels`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`website_id`,`organization_id`) REFERENCES `websites`(`id`,`organization_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `website_channels_uq` ON `website_channels` (`website_id`,`channel_id`);--> statement-breakpoint
CREATE TABLE `activity_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`website_id` text,
	`actor_type` text NOT NULL,
	`actor_user_id` text,
	`actor_name` text,
	`action` text NOT NULL,
	`target_type` text NOT NULL,
	`target_id` text NOT NULL,
	`metadata` text,
	`request_id` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`website_id`,`organization_id`) REFERENCES `websites`(`id`,`organization_id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "activity_logs_actor_check" CHECK(actor_type in ('user', 'system'))
);
--> statement-breakpoint
CREATE INDEX `activity_logs_org_idx` ON `activity_logs` (`organization_id`,`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `activity_logs_website_idx` ON `activity_logs` (`website_id`,`created_at`,`id`);--> statement-breakpoint
CREATE TABLE `idempotency_records` (
	`user_id` text NOT NULL,
	`route` text NOT NULL,
	`key` text NOT NULL,
	`request_hash` text NOT NULL,
	`status` text NOT NULL,
	`response_status` integer,
	`response_body` text,
	`expires_at` integer NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idempotency_records_uq` ON `idempotency_records` (`user_id`,`route`,`key`);--> statement-breakpoint
CREATE INDEX `idempotency_records_expiry_idx` ON `idempotency_records` (`expires_at`);--> statement-breakpoint
CREATE TABLE `purge_grants` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text NOT NULL,
	`website_id` text,
	`scope` text NOT NULL,
	`reason` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `security_audit_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`organization_id` text,
	`user_id` text,
	`event` text NOT NULL,
	`outcome` text NOT NULL,
	`ip_address` text,
	`user_agent` text,
	`metadata` text,
	`request_id` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	CONSTRAINT "security_audit_logs_outcome_check" CHECK(outcome in ('success', 'failure', 'denied'))
);
--> statement-breakpoint
CREATE INDEX `security_audit_logs_org_idx` ON `security_audit_logs` (`organization_id`,`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `security_audit_logs_user_idx` ON `security_audit_logs` (`user_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `support_requests` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`topic` text NOT NULL,
	`message` text NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	CONSTRAINT "support_requests_topic_check" CHECK(topic in ('question', 'problem', 'feature_request', 'billing')),
	CONSTRAINT "support_requests_status_check" CHECK(status in ('open', 'closed'))
);
--> statement-breakpoint
CREATE INDEX `support_requests_user_idx` ON `support_requests` (`user_id`,`created_at`);