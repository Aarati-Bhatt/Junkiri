import type { MessageKey } from "@junkiri/i18n";
import s from "./public.module.css";

// Real floods in Nepal, freely licensed on Wikimedia Commons. Wide shots, cropped
// so no affected person can be recognised. Re-encoded to WebP with all metadata
// (including the originals' GPS) stripped. They never stand for the palika on the page.
// CC BY-SA images are adapted (resized, tinted on screen) and credited below.
export interface PhotoInfo {
  file: string;
  widths: readonly [number, number];
  caption: MessageKey;
  who: string;
  licence: string;
  source: string;
}

export const PHOTOS = {
  triyuga: {
    file: "triyuga", widths: [1200, 2400], caption: "pi.photo.triyuga", who: "Rmfenner", licence: "CC BY-SA 4.0",
    source: "https://commons.wikimedia.org/wiki/File:Monsoonal_flooding_near_PG_Chowk,_Triyuga,_Nepal_2019_1913.jpg",
  },
  kosi: {
    file: "kosi-2008", widths: [1000, 2000], caption: "pi.photo.kosi", who: "NASA GSFC, MODIS Rapid Response", licence: "public domain",
    source: "https://commons.wikimedia.org/wiki/File:The_Kosi,_August_24,_2008.jpg",
  },
  torrent: {
    file: "torrent", widths: [1000, 2000], caption: "pi.photo.torrent", who: "Sudan Shrestha", licence: "CC BY-SA 3.0",
    source: "https://commons.wikimedia.org/wiki/File:Flood_stage_of_a_river.JPG",
  },
  biratnagar: {
    file: "biratnagar", widths: [800, 1400], caption: "pi.photo.biratnagar", who: "Sandeep Raut", licence: "CC BY-SA 4.0",
    source: "https://commons.wikimedia.org/wiki/File:Flood_in_Biratnagar_2019.jpg",
  },
} as const satisfies Record<string, PhotoInfo>;

// Decorative: the caption and credit sit in the footer, so the image itself is silent.
export function Photo({ photo, className, eager }: { photo: PhotoInfo; className?: string; eager?: boolean }) {
  const [small, large] = photo.widths;
  return (
    <div className={`${s.photo} ${className ?? ""}`} aria-hidden="true" data-parallax="">
      <img
        src={`/photos/${photo.file}-${small}.webp`}
        srcSet={`/photos/${photo.file}-${small}.webp ${small}w, /photos/${photo.file}-${large}.webp ${large}w`}
        sizes="100vw"
        alt=""
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        fetchPriority={eager ? "high" : "low"}
      />
    </div>
  );
}
