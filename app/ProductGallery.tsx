
"use client";

import { useState } from "react";

type GalleryItem = {
  url: string;
  mediaType: "image" | "video";
  description: string | null;
};

type Props = {
  items: GalleryItem[];
  fallbackImage: string;
  productName: string;
};

export default function ProductGallery({
  items,
  fallbackImage,
  productName,
}: Props) {
  const [activeIndex, setActiveIndex] = useState(0);

  const validFallback = /^https?:\/\//i.test(fallbackImage);

  const hasUploadedImage = items.some(
    (item) => item.mediaType === "image"
  );

  const galleryItems: GalleryItem[] =
    !hasUploadedImage && validFallback
      ? [
          {
            url: fallbackImage,
            mediaType: "image",
            description: "Imagen principal",
          },
          ...items,
        ]
      : items;

  if (galleryItems.length === 0) {
    return (
      <div className="flex h-[320px] items-center justify-center bg-gradient-to-br from-[#f8e8eb] to-[#ecd0d7] sm:h-[380px] lg:h-[420px]">
        <span className="text-8xl">🌹</span>
      </div>
    );
  }

  const safeIndex = Math.min(
    activeIndex,
    galleryItems.length - 1
  );

  const activeItem = galleryItems[safeIndex];

  return (
    <div className="overflow-hidden bg-gradient-to-br from-[#f8e8eb] to-[#ecd0d7]">
      <div className="flex h-[320px] items-center justify-center sm:h-[380px] lg:h-[420px]">
        {activeItem.mediaType === "video" ? (
          <video
            key={activeItem.url}
            src={activeItem.url}
            autoPlay
            muted
            playsInline
            preload="none"
            className="h-full w-full bg-black object-contain"
          />
        ) : (
          <img
            key={activeItem.url}
            src={activeItem.url}
            alt={activeItem.description || productName}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-contain p-2"
          />
        )}
      </div>

      {galleryItems.length > 1 && (
        <div className="flex gap-2 overflow-x-auto border-t border-white/60 bg-white/70 p-3">
          {galleryItems.map((item, index) => (
            <button
              key={`${item.url}-${index}`}
              type="button"
              onClick={() => setActiveIndex(index)}
              aria-label={`Ver archivo ${index + 1} de ${productName}`}
              className={`h-16 w-16 shrink-0 overflow-hidden rounded-lg border-2 ${
                safeIndex === index
                  ? "border-[#a96f80]"
                  : "border-transparent"
              }`}
            >
              {item.mediaType === "video" ? (
                <span className="flex h-full w-full items-center justify-center bg-gray-800 text-xs font-semibold text-white">
                  ▶ Video
                </span>
              ) : (
                <img
                  src={item.url}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover"
                />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
