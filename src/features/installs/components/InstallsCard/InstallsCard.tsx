import { Card } from "@/components/ui/card";
import { installPlatforms } from "@/db/schema";
import { ACTIVE_DAYS, PLATFORM_LABELS } from "@/features/installs/constants";

import type { InstallsCardProps } from "./types";

export default function InstallsCard({ stats }: InstallsCardProps) {
  return (
    <Card className="gap-4 px-5">
      <h2 className="font-semibold">Հավելվածի տեղադրումներ</h2>
      <div className="flex flex-wrap gap-x-12 gap-y-4">
        <div>
          <p className="text-sm text-muted-foreground">Ընդամենը</p>
          <p className="text-3xl font-bold">{stats.total}</p>
        </div>
        <div>
          <p className="text-sm text-muted-foreground">
            Ակտիվ վերջին {ACTIVE_DAYS} օրում
          </p>
          <p className="text-3xl font-bold">{stats.active}</p>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        {installPlatforms
          .map(
            (platform) =>
              `${PLATFORM_LABELS[platform]}՝ ${stats.byPlatform[platform]}`,
          )
          .join(" · ")}
      </p>
    </Card>
  );
}
