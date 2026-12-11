"use client";

import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CONTRACT_SELLER_ERROR, listedSellerName, type SellerRow } from "@/lib/connect-config";
import type { ConnectText } from "@/lib/connect-text";
import { PUBLIC_TEST_GATEWAY } from "@/lib/gateways";
import { format } from "@/lib/i18n/format";
import { shortHex } from "@/lib/utils";

/** A seller error in the page's language where the site has the words; the key parser's own text otherwise (program output). */
export const sellerErrorText = (error: string, t: ConnectText) => (error === CONTRACT_SELLER_ERROR ? t.limits.sellers.contractPackage : error);

/** The seller lines as the bridge will read them: a listed seller by name, a converted key, a pending or bad line. */
export function SellerList({ rows, onRetry, t }: { rows: readonly SellerRow[]; onRetry: () => void; t: ConnectText }) {
  if (rows.length === 0) return null;
  return (
    <ul className="space-y-1.5" aria-label={t.limits.sellers.label}>
      {rows.map((r) => {
        const name = r.value ? listedSellerName(r.value) : null;
        return (
          <li key={r.input} className="flex flex-wrap items-center gap-2 text-xs">
            {r.value ? (
              <>
                <Badge variant={name ? "success" : "secondary"}>
                  {name === PUBLIC_TEST_GATEWAY.name ? t.names.publicTestName : (name ?? t.limits.sellers.unnamed)}
                </Badge>
                <code lang="en" className="font-mono text-muted-foreground" title={r.value}>
                  {shortHex(r.value, 10, 6)}
                </code>
                {r.note === "converted from public key" && (
                  <span className="text-muted-foreground" title={r.input}>
                    {format(t.limits.sellers.converted, { key: shortHex(r.input, 8, 4) })}
                  </span>
                )}
              </>
            ) : (
              <>
                <Badge variant={r.pending ? "secondary" : "destructive"} className="font-mono" title={r.input}>
                  {shortHex(r.input, 10, 6)}
                </Badge>
                {r.pending ? (
                  <span className="text-muted-foreground">{t.limits.sellers.converting}</span>
                ) : (
                  <span className="min-w-0 text-destructive" lang={r.error === CONTRACT_SELLER_ERROR ? undefined : "en"}>
                    {r.error ? sellerErrorText(r.error, t) : null}
                  </span>
                )}
                {r.retryable && (
                  <Button type="button" size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={onRetry}>
                    {t.limits.sellers.retry}
                  </Button>
                )}
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}
