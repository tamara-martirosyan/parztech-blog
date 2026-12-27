"use client";

import { Bell, BellRing } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { isInstalledApp } from "@/lib/installed-app";

import type { PushToggleProps } from "./types";
import {
  claimFirstOffer,
  getSubscription,
  subscribe,
  unsubscribe,
} from "./utils";

const OFFER_TOAST_ID = "push-offer";

/**
 * Header bell for new-article notifications (installed app only). The first
 * time the app is opened, a message also offers to turn them on.
 */
export default function PushToggle({ publicKey }: PushToggleProps) {
  /** null until we know that the device supports push */
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [pending, setPending] = useState(false);

  const runUpdate = useCallback(async (update: () => Promise<void>) => {
    // Otherwise the offer could start a second request alongside the bell
    toast.dismiss(OFFER_TOAST_ID);
    setPending(true);
    try {
      await update();
    } catch (error) {
      console.error("Push update failed", error);
      toast.error("Չհաջողվեց։ Ստուգիր կապը և փորձիր կրկին։");
    } finally {
      setPending(false);
    }
  }, []);

  const enable = useCallback(
    () =>
      runUpdate(async () => {
        const permission = await Notification.requestPermission();
        if (permission === "denied") {
          toast.error(
            "Ծանուցումներն արգելված են։ Թույլատրիր դրանք սարքի կարգավորումներում։",
          );
        }
        if (permission !== "granted") return;
        await subscribe(publicKey);
        setEnabled(true);
        toast.success("Կտեղեկացնենք, երբ նոր հոդված հրապարակվի 🎉");
      }),
    [publicKey, runUpdate],
  );

  const disable = () =>
    runUpdate(async () => {
      await unsubscribe();
      setEnabled(false);
      toast.success("Ծանուցումներն անջատված են");
    });

  useEffect(() => {
    if (
      !isInstalledApp() ||
      !("serviceWorker" in navigator) ||
      !("PushManager" in window) ||
      !("Notification" in window)
    ) {
      return;
    }
    getSubscription()
      .then((subscription) => {
        setEnabled(subscription !== null);
        if (subscription || !claimFirstOffer()) return;
        toast("Տեղեկացնե՞նք նոր հոդվածների մասին", {
          id: OFFER_TOAST_ID,
          description: "Սա կարող ես ցանկացած պահի փոխել վերևի զանգակով։",
          duration: Infinity,
          // Browsers show the permission dialog only after a tap
          action: { label: "Միացնել", onClick: enable },
          cancel: { label: "Ոչ հիմա", onClick: () => {} },
        });
      })
      .catch((error) => console.error("Push state check failed", error));
  }, [enable]);

  if (enabled === null) return null;

  const label = enabled
    ? "Անջատել նոր հոդվածների ծանուցումները"
    : "Միացնել նոր հոդվածների ծանուցումները";

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            aria-label={label}
            aria-pressed={enabled}
            disabled={pending}
            onClick={enabled ? disable : enable}
          />
        }
      >
        {enabled ? (
          <BellRing className="size-4 text-primary" />
        ) : (
          <Bell className="size-4" />
        )}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
