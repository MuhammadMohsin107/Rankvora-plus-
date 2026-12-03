import "server-only";

/** Prompt versions. Every change to the wording makes a new version; earlier ones never change. */
import { z } from "zod";

import { matchKeys } from "@/shared/domain/prompts/prompt-text";
import { appliedClause, atomic, prepare, raw } from "@/backend/db/atomic";
import { conflict, invalid, versionConflict } from "@/backend/http/errors";
import type { ApiContext } from "@/backend/http/handler";
import { newChangeId, newId } from "@/backend/core/ids";
import { activityStatement } from "@/backend/logs/activity";
import { assertWritableWebsite, stillAuthorized, websiteWritable, type PromptAccess } from "@/backend/tenancy/guard";
import { version } from "@/backend/core/validation";
import { brandNames } from "@/backend/modules/brand/profile";
import {
  changeNote,
  decoratePrompts,
  duplicatePrompt,
  findExactWording,
  loadPromptRow,
  nearDuplicates,
  promptActivity,
  promptText,
  rethrowDuplicate,
} from "@/backend/modules/prompts/shared";

export const newVersionSchema = z.strictObject({ version, text: promptText, note: changeNote.nullish() });

type VersionRow = { id: string; version: number; text: string; note: string | null; createdByName: string; createdAt: number };

const VERSION_SELECT = `select id as id, version as version, text as text, change_note as note, created_by_name as createdByName, created_at as createdAt
  from prompt_versions`;

const toDto = (row: VersionRow) => ({ ...row, createdAt: new Date(row.createdAt).toISOString() });

export async function listVersions(context: ApiContext, scope: PromptAccess) {
  const { results } = await prepare(context.d1, raw(`${VERSION_SELECT} where prompt_id = ? order by version desc limit 200`, scope.promptId)).all<VersionRow>();
  return results.map(toDto);
}

export async function createVersion(context: ApiContext, scope: PromptAccess, input: z.output<typeof newVersionSchema>) {
  assertWritableWebsite(scope);
  const prompt = await loadPromptRow(context, scope, scope.promptId);
  if (prompt.status === "archived") throw conflict("prompt_archived", "Restore the prompt before changing its wording.");
  if (input.text === prompt.text) throw invalid({ text: "Nothing changed." });
  const keys = matchKeys(input.text, prompt.topic);
  const existing = await findExactWording(context, scope.websiteId, prompt.market, prompt.language, keys.matchKeyStrict, scope.promptId);
  if (existing) throw duplicatePrompt(existing.id);

  const changeId = newChangeId();
  const guard = appliedClause({ table: "prompts", id: scope.promptId, changeId });
  const number = prompt.currentVersion + 1;
  const writable = websiteWritable(scope);
  const actor = stillAuthorized(scope);
  let updated: number;
  try {
    [updated] = await atomic(context.d1, [
      raw(
        `update prompts set text = ?, match_key_strict = ?, match_key_loose = ?, search_key = ?, normalizer_version = ?, current_version = ?,
            version = version + 1, change_id = ?, updated_at = ?
          where id = ? and website_id = ? and version = ? and current_version = ? and status <> 'archived' and ${writable.sql} and ${actor.sql}`,
        input.text,
        keys.matchKeyStrict,
        keys.matchKeyLoose,
        keys.searchKey,
        keys.normalizerVersion,
        number,
        changeId,
        context.now,
        scope.promptId,
        scope.websiteId,
        input.version,
        prompt.currentVersion,
        ...writable.params,
        ...actor.params,
      ),
      raw(
        `insert into prompt_versions (id, organization_id, website_id, prompt_id, version, text, change_note, created_by_user_id, created_by_name, created_at)
         select ?, organization_id, website_id, id, current_version, text, ?, ?, ?, ? from prompts where id = ? and change_id = ?`,
        newId("pmv"),
        input.note ?? null,
        scope.userId,
        scope.userName,
        context.now,
        scope.promptId,
        changeId,
      ),
      activityStatement(promptActivity(context, scope, "prompt.version_created", scope.promptId, { version: number }), guard),
    ]);
  } catch (error) {
    rethrowDuplicate(error);
  }
  if (updated === 0) throw versionConflict();
  context.commit();
  const [dto] = await decoratePrompts(context, [await loadPromptRow(context, scope, scope.promptId)], await brandNames(context, scope));
  return { prompt: dto, nearDuplicates: await nearDuplicates(context, scope.websiteId, prompt.market, prompt.language, input.text, scope.promptId) };
}
