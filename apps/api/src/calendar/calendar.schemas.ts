import { z } from "zod";

export const EVENT_REPEATS = ["daily", "weekly", "monthly", "yearly"] as const;
export const EVENT_COLORS = ["blue", "green", "yellow", "orange", "pink", "purple", "grey"] as const;

export const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date.")
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s && s >= "2000-01-01" && s <= "2099-12-31";
  }, "Choose a real date.");
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Choose a time.");

const fields = {
  title: z.string().transform((s) => s.replace(/\s+/g, " ").trim()).pipe(z.string().min(1, "Give the event a name.").max(200, "Use at most 200 characters for the name.")),
  startsOn: day,
  endsOn: day,
  startTime: clock.nullable(),
  endTime: clock.nullable(),
  location: z.string().transform((s) => s.replace(/\s+/g, " ").trim()).pipe(z.string().max(200, "Use at most 200 characters for the place.")),
  notes: z.string().transform((s) => s.trim()).pipe(z.string().max(2000, "Use at most 2,000 characters for notes.")),
  repeat: z.enum(EVENT_REPEATS).nullable(),
  color: z.enum(EVENT_COLORS).nullable(),
};

/** Checks that apply to a whole event, new or changed. */
export function checkEvent(e: { startsOn: string; endsOn: string; startTime: string | null; endTime: string | null }): [string, string] | null {
  if (e.endsOn < e.startsOn) return ["endsOn", "The end can't be before the start."];
  if ((e.startTime === null) !== (e.endTime === null)) return ["endTime", "Set both a start and an end time, or make it all day."];
  if (e.startTime && e.endTime && e.endsOn === e.startsOn && e.endTime < e.startTime) return ["endTime", "The end time can't be before the start time."];
  const days = (Date.parse(`${e.endsOn}T00:00:00Z`) - Date.parse(`${e.startsOn}T00:00:00Z`)) / 864e5;
  if (days > 62) return ["endsOn", "An event can last at most 62 days."];
  return null;
}

export const eventSchema = z
  .object({
    title: fields.title,
    startsOn: fields.startsOn,
    endsOn: fields.endsOn.optional(),
    startTime: fields.startTime.default(null),
    endTime: fields.endTime.default(null),
    location: fields.location.default(""),
    notes: fields.notes.default(""),
    repeat: fields.repeat.default(null),
    color: fields.color.default(null),
  })
  .transform((e) => ({ ...e, endsOn: e.endsOn ?? e.startsOn }));
export type EventInput = z.infer<typeof eventSchema>;

export const eventPatchSchema = z
  .object(fields)
  .partial()
  .refine((p) => Object.keys(p).length > 0, { message: "Nothing to change." });
export type EventPatch = z.infer<typeof eventPatchSchema>;

export const rangeSchema = z
  .object({ from: day, to: day })
  .refine((r) => r.to >= r.from, { message: "The end of the range can't be before its start.", path: ["to"] })
  .refine((r) => Date.parse(`${r.to}T00:00:00Z`) - Date.parse(`${r.from}T00:00:00Z`) <= 92 * 864e5, { message: "Ask for at most 92 days at a time.", path: ["to"] });
