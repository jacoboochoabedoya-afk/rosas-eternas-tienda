
"use client";

import { useState } from "react";

type Photo = {
  url: string;
  description: string | null;
};

type Props = {
  items: Photo[];
  fallbackImage: string;
  addonName: string;
};

export default function AddonGallery({
  items,
  fallbackImage,
  addonName,
}: Props) {
  const [activeIndex, setActiveIndex] = useState(0);

  const validFallback = /^https?:\/\//i.test(fallbackImage);

  const photos =
    items.length > 0
      ? items
      : validFallback
        ? [{ url: fallbackImage, description: null }]
        : [];

  if (photos.length === 0) {
    return (
      <div className="flex h-44 items-center justify-center bg-[#faf0f2]">
        <span className="text-6xl">🎀</span>
      </div>
    );
  }

  const safeIndex = Math.min(activeIndex, photos.length - 1);
  const activePhoto = photos[safeIndex];

  return (
    <div className="overflow-hidden bg-[#faf0f2]">
      <div className="flex h-44 items-center justify-center sm:h-52">
        <img
          key={activePhoto.url}
          src={activePhoto.url}
          alt={activePhoto.description || addonName}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-contain p-2"
        />
      </div>

      {photos.length > 1 && (
        <div className="flex gap-2 overflow-x-auto border-t border-white p-3">
          {photos.map((photo, index) => (
            <button
              key={`${photo.url}-${index}`}
              type="button"
              onClick={() => setActiveIndex(index)}
              aria-label={`Ver fotografía ${index + 1} de ${addonName}`}
              className={`h-14 w-14 shrink-0 overflow-hidden rounded-lg border-2 ${
                safeIndex === index
                  ? "border-pink-500"
                  : "border-transparent"
              }`}
            >
              <img
                src={photo.url}
                alt=""
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
