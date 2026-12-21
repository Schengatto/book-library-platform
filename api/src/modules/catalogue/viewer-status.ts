import { z } from "zod";
import type { CurrentUser } from "#src/shared/http/current-user";

export const viewerStatusSchema = z.strictObject({
  myBorrowing: z
    .strictObject({
      id: z.string(),
      status: z.string(),
      holdExpiresAt: z.iso.datetime(),
      dueDate: z.iso.date().nullable(),
    })
    .nullable(),
  myWaitlist: z.strictObject({ position: z.int() }).nullable(),
});

export type ViewerStatus = z.infer<typeof viewerStatusSchema>;

export interface ViewerStatusLookup {
  findViewerStatus(viewer: CurrentUser, referenceId: string): Promise<ViewerStatus>;
}
