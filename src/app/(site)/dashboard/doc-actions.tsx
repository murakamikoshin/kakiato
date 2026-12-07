"use client";

import { useState, useTransition } from "react";
import { deleteDocument, unpublishDocument } from "@/app/actions/documents";
import { Button, ButtonLink } from "@/components/ui/button";

export function DocActions({ id, status }: { id: string; status: string }) {
  const [confirm, setConfirm] = useState<null | "unpublish" | "delete">(null);
  const [pending, start] = useTransition();

  if (confirm) {
    const text =
      confirm === "unpublish"
        ? "非公開にすると元に戻せません。"
        : status === "draft"
          ? "削除すると元に戻せません。"
          : "証明書も見られなくなります。元に戻せません。";
    return (
      <div className="flex w-full flex-wrap items-center justify-end gap-3 rounded-md bg-danger-soft px-4 py-3 sm:w-auto">
        <p className="text-sm text-danger">{text}</p>
        <Button
          size="sm"
          variant="danger"
          disabled={pending}
          onClick={() => start(() => (confirm === "unpublish" ? unpublishDocument(id) : deleteDocument(id)))}
        >
          {confirm === "unpublish" ? "非公開にする" : "削除する"}
        </Button>
        <Button size="sm" variant="quiet" onClick={() => setConfirm(null)}>
          やめる
        </Button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1">
      {status === "draft" && (
        <ButtonLink href={`/write/${id}`} size="sm" variant="secondary">
          続きを書く
        </ButtonLink>
      )}
      {status === "published" && (
        <Button size="sm" variant="quiet" onClick={() => setConfirm("unpublish")}>
          非公開にする
        </Button>
      )}
      <Button size="sm" variant="quiet" onClick={() => setConfirm("delete")}>
        削除
      </Button>
    </div>
  );
}
