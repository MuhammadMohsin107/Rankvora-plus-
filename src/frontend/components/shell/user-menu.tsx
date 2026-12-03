"use client";

import { useState } from "react";

import { initialsOf, UserAvatar } from "@/frontend/components/ui/avatar";
import { Badge } from "@/frontend/components/ui/badge";
import { Menu, type MenuItem } from "@/frontend/components/ui/menu";
import { ConfirmDialog } from "@/frontend/components/ui/overlay";
import { useToast } from "@/frontend/components/ui/toast";
import { demoStore, simulatedToast, useDemoReset } from "@/frontend/demo-state";
import { downloadFile } from "@/frontend/features/settings/invoice-files";
import type { Member } from "@/frontend/types/core";

import { useIsNarrow } from "./page-chrome";
import { useTheme } from "./theme-toggle";

const ROLE_LABEL = { owner: "Owner", admin: "Admin", editor: "Editor", auditor: "Auditor", viewer: "Viewer" } as const;

/**
 * Account menu: demo data export and the one confirmed reset. Navigation lives in the sidebar. The theme switch
 * is in the header; on phones, where the header has no room for it, it is here instead.
 */
export function UserMenu({ user }: { user: Member }) {
  const [theme, toggleTheme] = useTheme();
  const narrow = useIsNarrow();
  const reset = useDemoReset();
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);

  const themeItems: MenuItem[] = narrow
    ? [{ label: theme === "dark" ? "Light theme" : "Dark theme", icon: theme === "dark" ? "sun" : "moon", onSelect: toggleTheme }, { type: "separator" }]
    : [];
  const items: MenuItem[] = [
    ...themeItems,
    {
      label: "Export demo data",
      icon: "download",
      onSelect: () => {
        downloadFile("rankvora-demo-data.json", "application/json", `${JSON.stringify(demoStore.getSnapshot(), null, 2)}\n`);
        toast.push(simulatedToast("Demo data file prepared", "info"));
      },
    },
    { label: "Reset demo data", icon: "undo", tone: "danger", onSelect: () => setConfirming(true) },
  ];

  return (
    <>
      <Menu
        align="end"
        width={256}
        label="Account"
        header={
          <div className="min-w-0">
            <p className="truncate text-body-sm font-semibold text-fg">{user.name}</p>
            <p className="truncate text-helper text-fg-muted">{user.email}</p>
            <Badge tone="accent" className="mt-1.5">{ROLE_LABEL[user.role]}</Badge>
          </div>
        }
        items={items}
        trigger={
          <button
            type="button"
            aria-label={`Account menu, ${user.name}, ${initialsOf(user.name)}`}
            className="flex size-btn shrink-0 cursor-pointer items-center justify-center rounded-full transition-opacity duration-[var(--dur-fast)] hover:opacity-85 pointer-coarse:size-11"
          >
            <UserAvatar name={user.name} size="md" />
          </button>
        }
      />
      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={() => {
          reset();
          setConfirming(false);
        }}
        title="Reset demo data?"
        confirmLabel="Reset demo data"
      >
        Websites, prompts, tasks and other changes you made in this browser are removed. The built-in demo data stays.
      </ConfirmDialog>
    </>
  );
}
