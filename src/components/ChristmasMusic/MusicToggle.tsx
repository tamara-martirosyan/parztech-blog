"use client";

import { Music } from "lucide-react";
import { useEffect, useSyncExternalStore } from "react";

import { useSnowSeason } from "@/components/Snowfall";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

import {
  armAutoplay,
  isMusicPlaying,
  subscribeMusic,
  TOGGLE_ATTRIBUTE,
  toggleMusic,
} from "./musicPlayer";

/**
 * Header button for the Christmas music (in season only). The music
 * autoplays on every visit; the button switches it off and on.
 */
export default function MusicToggle() {
  const inSeason = useSnowSeason();
  const playing = useSyncExternalStore(
    subscribeMusic,
    isMusicPlaying,
    () => false,
  );

  useEffect(() => {
    if (inSeason) armAutoplay();
  }, [inSeason]);

  if (!inSeason) return null;

  const label = playing
    ? "Անջատել ամանորյա երաժշտությունը"
    : "Միացնել ամանորյա երաժշտությունը";

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            aria-label={label}
            aria-pressed={playing}
            {...{ [TOGGLE_ATTRIBUTE]: "" }}
            onClick={toggleMusic}
          />
        }
      >
        <Music
          className={cn(
            "size-4 transition-colors",
            playing && "animate-bounce text-brand-pink",
          )}
        />
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
