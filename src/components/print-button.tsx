"use client";

import { Button } from "@/components/ui/button";

export function PrintButton({ label = "Print" }: { label?: string }) {
  return (
    <Button type="button" variant="outline" className="h-11 rounded-full px-4" onClick={() => window.print()}>
      {label}
    </Button>
  );
}
