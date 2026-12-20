import { notFound } from "next/navigation";
import { Gallery } from "./Gallery";

/** Component gallery, development only. */
export default function GalleryPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <Gallery />;
}
