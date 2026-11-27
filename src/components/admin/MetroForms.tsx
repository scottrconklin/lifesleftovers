"use client";

import { useActionState } from "react";
import { saveAreaAction, saveMetroAction, type AdminFormState } from "@/app/admin/metros/actions";
import { FormMessage } from "@/components/forms/FormMessage";
import { SubmitButton } from "@/components/forms/SubmitButton";

const input =
  "h-11 rounded-lg border border-brand-line-strong bg-white px-3 text-[15px] text-brand-navy";
const label = "flex flex-col gap-1 text-sm font-bold text-brand-navy";
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export type MetroValues = {
  id: string | null;
  name: string;
  shortName: string;
  status: "waitlist" | "seeding" | "open";
  centerZip: string;
  serviceRadiusMiles: number;
  timeZone: string;
  closingWeekday: number;
  closingStartsAt: string;
  closingEndsAt: string;
  listingsToOpen: number;
};

/** A metro's settings: names, status, center and reach, and its Closing Night. */
export function MetroForm({ values }: { values: MetroValues }) {
  const [state, action] = useActionState<AdminFormState, FormData>(saveMetroAction, null);
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      {values.id ? <input type="hidden" name="metroId" value={values.id} /> : null}
      <label className={label}>
        Name
        <input
          name="name"
          defaultValue={values.name}
          placeholder="Greater Austin"
          className={input}
        />
      </label>
      <label className={label}>
        Short name (used in copy)
        <input
          name="shortName"
          defaultValue={values.shortName}
          placeholder="Austin"
          className={input}
        />
      </label>
      <label className={label}>
        Status
        <select name="status" defaultValue={values.status} className={input}>
          <option value="waitlist">Waitlist: collecting signups</option>
          <option value="seeding">Seeding: hosts listing, not public</option>
          <option value="open">Open: Closing Nights run</option>
        </select>
      </label>
      <label className={label}>
        Center zip
        <input
          name="centerZip"
          defaultValue={values.centerZip}
          inputMode="numeric"
          maxLength={5}
          className={input}
        />
      </label>
      <label className={label}>
        Reach (miles from the center)
        <input
          name="serviceRadiusMiles"
          type="number"
          min={5}
          max={150}
          defaultValue={values.serviceRadiusMiles}
          className={input}
        />
      </label>
      <label className={label}>
        Time zone
        <input name="timeZone" defaultValue={values.timeZone} className={input} />
      </label>
      <label className={label}>
        Closing Night day
        <select name="closingWeekday" defaultValue={values.closingWeekday} className={input}>
          {WEEKDAYS.map((d, i) => (
            <option key={d} value={i}>
              {d}
            </option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className={label}>
          Starts
          <input
            name="closingStartsAt"
            type="time"
            defaultValue={values.closingStartsAt}
            className={input}
          />
        </label>
        <label className={label}>
          Ends
          <input
            name="closingEndsAt"
            type="time"
            defaultValue={values.closingEndsAt}
            className={input}
          />
        </label>
      </div>
      <label className={label}>
        Opens at about this many live listings
        <input
          name="listingsToOpen"
          type="number"
          min={0}
          defaultValue={values.listingsToOpen}
          className={input}
        />
      </label>
      <div className="flex flex-col gap-2 sm:col-span-2">
        {state ? (
          <FormMessage tone={state.ok ? "success" : "error"}>{state.message}</FormMessage>
        ) : null}
        <SubmitButton pendingLabel="Saving…" className="self-start">
          {values.id ? "Save metro" : "Create metro"}
        </SubmitButton>
      </div>
    </form>
  );
}

/** Add an area (or edit one): a name and the zips it covers. */
export function AreaForm({
  metroId,
  area,
}: {
  metroId: string;
  area?: { id: string; name: string; zips: string[] };
}) {
  const [state, action] = useActionState<AdminFormState, FormData>(saveAreaAction, null);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="metroId" value={metroId} />
      {area ? <input type="hidden" name="areaId" value={area.id} /> : null}
      <label className={label}>
        Area name
        <input name="name" defaultValue={area?.name} placeholder="Katy" className={input} />
      </label>
      <label className={`${label} min-w-64 flex-1`}>
        Zips (the middle of these is its center)
        <input
          name="zips"
          defaultValue={area?.zips.join(", ")}
          placeholder="77494, 77450"
          className={input}
        />
      </label>
      <SubmitButton pendingLabel="Saving…" variant="outline" className="bg-white">
        {area ? "Save" : "Add area"}
      </SubmitButton>
      {state ? (
        <FormMessage tone={state.ok ? "success" : "error"} className="basis-full">
          {state.message}
        </FormMessage>
      ) : null}
    </form>
  );
}
