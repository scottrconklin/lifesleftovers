"use client";

import { useRouter } from "next/navigation";
import { PhotoUploader } from "@/components/sell/PhotoUploader";
import type { PhotoView } from "@/server/listings/views";

/** After the first bid a seller can still add photos, never remove or reorder them. */
export function AddPhotos({
  listingId,
  photos,
  max,
}: {
  listingId: string;
  photos: PhotoView[];
  max: number;
}) {
  const router = useRouter();
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-bold text-brand-navy">Add photos</h3>
      <PhotoUploader
        listingId={listingId}
        photos={photos}
        max={max}
        canRemove={false}
        label="Photo"
        onChange={() => router.refresh()}
      />
    </div>
  );
}
