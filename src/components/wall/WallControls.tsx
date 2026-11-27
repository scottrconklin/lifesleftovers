"use client";

import { useRouter } from "next/navigation";
import { useId, useOptimistic, useState, useTransition } from "react";
import { CATEGORIES } from "@/lib/listing-options";
import {
  WALL_SHOWS,
  WALL_SORTS,
  wallHref,
  type WallQuery,
  type WallShow,
  type WallSort,
} from "@/lib/wall";
import type { CategorySlug } from "@/lib/listing-options";

/** Categories shown before "All 13 categories" (mockup DesktopWall.dc.html). */
const FIRST_CATEGORIES = 5;

/**
 * Navigate to the filtered wall. The controls show the new choice at once (optimistically)
 * while the server renders the results.
 */
function useWallNavigation(path: string, query: WallQuery) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [shown, setShown] = useOptimistic(query);
  const go = (change: Partial<WallQuery>) =>
    start(() => {
      setShown({ ...shown, ...change });
      router.push(wallHref(path, shown, change), { scroll: false });
    });
  return { go, pending, query: shown };
}

const checkbox = "size-4.5 shrink-0 accent-brand-navy";
const row = "flex min-h-11 cursor-pointer items-center gap-2.5 text-[15px] text-brand-navy";

/**
 * The filter panel: Show (one at a time) and Categories (any number). Desktop shows it as the
 * left sidebar; phones open it from "Filters". Every change updates the URL.
 */
export function WallFilterPanel({ path, query: current }: { path: string; query: WallQuery }) {
  const { go, pending, query } = useWallNavigation(path, current);
  const radioName = useId();
  const [allCategories, setAllCategories] = useState(
    query.categories.some((c) => CATEGORIES.findIndex((x) => x.slug === c) >= FIRST_CATEGORIES),
  );
  const shown = allCategories ? CATEGORIES : CATEGORIES.slice(0, FIRST_CATEGORIES);
  const toggle = (slug: CategorySlug, on: boolean) =>
    go({
      categories: on ? [...query.categories, slug] : query.categories.filter((c) => c !== slug),
    });
  return (
    <div className="flex flex-col gap-5" aria-busy={pending}>
      <fieldset>
        <legend className="text-[15px] font-bold text-brand-navy">Show</legend>
        <div className="mt-1 flex flex-col">
          {WALL_SHOWS.map((s) => (
            <label key={s.slug} className={row}>
              <input
                type="radio"
                name={radioName}
                value={s.slug}
                checked={query.show === s.slug}
                onChange={() => go({ show: s.slug as WallShow })}
                className={checkbox}
              />
              {s.slug === "all" ? "Everything" : s.label}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="text-[15px] font-bold text-brand-navy">Categories</legend>
        <div className="mt-1 flex flex-col">
          {shown.map((c) => (
            <label key={c.slug} className={row}>
              <input
                type="checkbox"
                checked={query.categories.includes(c.slug)}
                onChange={(e) => toggle(c.slug, e.target.checked)}
                className={checkbox}
              />
              {c.label}
            </label>
          ))}
          {allCategories ? null : (
            <button
              type="button"
              onClick={() => setAllCategories(true)}
              className="min-h-11 self-start text-sm font-bold text-brand-navy underline-offset-2 hover:underline"
            >
              All {CATEGORIES.length} categories
            </button>
          )}
        </div>
      </fieldset>
    </div>
  );
}

export function WallSortSelect({ path, query: current }: { path: string; query: WallQuery }) {
  const { go, query } = useWallNavigation(path, current);
  return (
    <label className="flex items-center gap-2 text-sm font-bold text-brand-navy">
      Sort
      <select
        value={query.sort}
        onChange={(e) => go({ sort: e.target.value as WallSort })}
        className="h-11 rounded-[10px] border-[1.5px] border-brand-line-strong bg-white px-2.5 text-sm text-brand-navy"
      >
        {WALL_SORTS.map((s) => (
          <option key={s.slug} value={s.slug}>
            {s.label}
          </option>
        ))}
      </select>
    </label>
  );
}
