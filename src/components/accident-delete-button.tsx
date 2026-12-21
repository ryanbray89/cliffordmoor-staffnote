"use client";

import { deleteAccident } from "@/lib/actions";
import { Button } from "@/components/ui/button";

export function AccidentDeleteButton({ id, refNumber }: { id: string; refNumber: string }) {
  return (
    <form
      action={deleteAccident}
      onSubmit={(event) => {
        if (!window.confirm(`Delete ${refNumber}? This cannot be undone.`)) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="outline" className="h-12 w-full rounded-2xl text-base">
        Delete this entry
      </Button>
    </form>
  );
}
