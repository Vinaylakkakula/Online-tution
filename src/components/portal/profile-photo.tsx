"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useAuth, type Profile } from "@/context/auth-context";
import { squarePhoto } from "@/lib/media/shrink-image";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

const BUCKET = "avatars";
const links = new Map<string, Promise<string | null>>();

/** Photos are private: this asks for a link that works for one day. */
function photoLink(path: string) {
  let link = links.get(path);
  if (!link) {
    link = createClient()
      .storage.from(BUCKET)
      .createSignedUrl(path, 86400)
      .then(({ data }) => data?.signedUrl ?? null)
      .catch(() => null);
    links.set(path, link);
    void link.then((url) => url || links.delete(path));
  }
  return link;
}

/** The person's photo, or the first letter of their name. */
export function Avatar({ user, className }: { user: Pick<Profile, "full_name" | "avatar_url"> | null; className?: string }) {
  const path = user?.avatar_url ?? null;
  const [photo, setPhoto] = useState<{ path: string; url: string } | null>(null);
  useEffect(() => {
    if (!path) return;
    let alive = true;
    void photoLink(path).then((url) => alive && url && setPhoto({ path, url }));
    return () => {
      alive = false;
    };
  }, [path]);
  return (
    <span className={cn("grid shrink-0 place-items-center overflow-hidden rounded-full bg-accent-soft font-semibold uppercase text-accent", className)} aria-hidden="true">
      {path && photo?.path === path ? (
        // eslint-disable-next-line @next/next/no-img-element -- a private, expiring link must not go through the image optimiser
        <img src={photo.url} alt="" className="h-full w-full object-cover" onError={() => setPhoto(null)} />
      ) : (
        (user?.full_name?.trim().charAt(0) ?? "·")
      )}
    </span>
  );
}

/** Choosing, replacing and removing the signed-in person's photo. Render `input` once and call `choose` from a button. */
export function useProfilePhoto() {
  const { user, refreshProfile } = useAuth();
  const [busy, setBusy] = useState(false);
  const field = useRef<HTMLInputElement>(null);

  async function store(file: File | null) {
    if (!user || busy) return;
    setBusy(true);
    const s = createClient();
    const files = s.storage.from(BUCKET);
    const old = user.avatar_url;
    try {
      let path: string | null = null;
      if (file) {
        const photo = await squarePhoto(file);
        path = `${user.id}/${Date.now()}.${photo.type === "image/webp" ? "webp" : "jpg"}`;
        const { error } = await files.upload(path, photo, { contentType: photo.type });
        if (error) throw new Error("The photo could not be uploaded. Please try again.");
      }
      const { error } = await s.from("profiles").update({ avatar_url: path }).eq("id", user.id);
      if (error) {
        if (path) await files.remove([path]);
        throw new Error("The photo could not be saved. Please try again.");
      }
      if (old) await files.remove([old]);
      await refreshProfile();
      toast.success(file ? "Photo updated." : "Photo removed.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The photo could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  const input = (
    <input
      ref={field}
      type="file"
      accept="image/jpeg,image/png,image/webp"
      className="hidden"
      aria-label="Choose a profile photo"
      onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (file) void store(file);
      }}
    />
  );
  return { busy, input, choose: () => field.current?.click(), remove: () => store(null), hasPhoto: !!user?.avatar_url };
}
