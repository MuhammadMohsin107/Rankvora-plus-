import "server-only";

/** Endpoints for the prompt library: /websites/:websiteId/prompts, /prompt-groups and /prompts/:promptId. */
import { MAX_IMPORT_BODY_BYTES } from "@/shared/domain/limits";
import { apiHandler } from "@/backend/http/handler";
import { bulkPrompts, bulkSchema, copyPrompts } from "@/backend/modules/prompts/bulk";
import { createGroup, createGroupSchema, listGroups, removeGroup, removeGroupSchema, renameGroup, renameGroupSchema } from "@/backend/modules/prompts/groups";
import { importPrompts, importSchema } from "@/backend/modules/prompts/import";
import {
  changePromptStatus,
  createPrompt,
  createPromptSchema,
  getPrompt,
  listPrompts,
  listPromptsSchema,
  promptHistory,
  promptStatusSchema,
  updatePrompt,
  updatePromptSchema,
} from "@/backend/modules/prompts/service";
import { createVersion, listVersions, newVersionSchema } from "@/backend/modules/prompts/versions";
import { requirePrompt, requireWebsite } from "@/backend/tenancy/guard";

export const promptsList = apiHandler({ name: "prompts.list" }, async (context) => {
  const scope = await requireWebsite(context, context.params.websiteId, "prompt.read");
  return { data: await listPrompts(context, scope, context.query(listPromptsSchema)) };
});

export const promptsCreate = apiHandler({ name: "prompts.create", idempotent: true }, async (context) => {
  const scope = await requireWebsite(context, context.params.websiteId, "prompt.write");
  return { status: 201, data: await createPrompt(context, scope, context.body(createPromptSchema)) };
});

export const promptsBulk = apiHandler({ name: "prompts.bulk", idempotent: true }, async (context) => {
  const reader = await requireWebsite(context, context.params.websiteId, "prompt.read");
  const input = context.body(bulkSchema);
  if (input.action !== "copy") {
    const scope = await requireWebsite(context, context.params.websiteId, "prompt.write");
    return { data: await bulkPrompts(context, scope, input) };
  }
  // Copying only reads the source website; it needs write access to the target.
  const destination = await requireWebsite(context, input.targetWebsiteId as string, "prompt.write");
  return { data: await copyPrompts(context, reader, destination, input) };
});

export const promptsImport = apiHandler({ name: "prompts.import", idempotent: true, maxBodyBytes: MAX_IMPORT_BODY_BYTES }, async (context) => {
  const scope = await requireWebsite(context, context.params.websiteId, "prompt.write");
  return { data: await importPrompts(context, scope, context.body(importSchema)) };
});

export const groupsList = apiHandler({ name: "prompt_groups.list" }, async (context) => {
  const scope = await requireWebsite(context, context.params.websiteId, "prompt.read");
  return { data: await listGroups(context, scope) };
});

export const groupsCreate = apiHandler({ name: "prompt_groups.create", idempotent: true }, async (context) => {
  const scope = await requireWebsite(context, context.params.websiteId, "prompt.write");
  return { status: 201, data: await createGroup(context, scope, context.body(createGroupSchema)) };
});

export const groupRename = apiHandler({ name: "prompt_groups.rename" }, async (context) => {
  const scope = await requireWebsite(context, context.params.websiteId, "prompt.write");
  return { data: await renameGroup(context, scope, context.params.groupId, context.body(renameGroupSchema)) };
});

export const groupRemove = apiHandler({ name: "prompt_groups.remove" }, async (context) => {
  const scope = await requireWebsite(context, context.params.websiteId, "prompt.write");
  return { data: await removeGroup(context, scope, context.params.groupId, context.body(removeGroupSchema)) };
});

export const promptGet = apiHandler({ name: "prompts.get" }, async (context) => {
  const scope = await requirePrompt(context, context.params.promptId, "prompt.read");
  return { data: await getPrompt(context, scope) };
});

export const promptUpdate = apiHandler({ name: "prompts.update" }, async (context) => {
  const scope = await requirePrompt(context, context.params.promptId, "prompt.write");
  return { data: await updatePrompt(context, scope, context.body(updatePromptSchema)) };
});

export const promptStatus = apiHandler({ name: "prompts.status" }, async (context) => {
  const scope = await requirePrompt(context, context.params.promptId, "prompt.write");
  return { data: await changePromptStatus(context, scope, context.body(promptStatusSchema)) };
});

export const versionsList = apiHandler({ name: "prompts.versions" }, async (context) => {
  const scope = await requirePrompt(context, context.params.promptId, "prompt.read");
  return { data: await listVersions(context, scope) };
});

export const versionsCreate = apiHandler({ name: "prompts.version_create", idempotent: true }, async (context) => {
  const scope = await requirePrompt(context, context.params.promptId, "prompt.write");
  return { status: 201, data: await createVersion(context, scope, context.body(newVersionSchema)) };
});

export const promptActivityList = apiHandler({ name: "prompts.activity" }, async (context) => {
  const scope = await requirePrompt(context, context.params.promptId, "prompt.read");
  return { data: await promptHistory(context, scope) };
});
