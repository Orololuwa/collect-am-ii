/**
 * Businesses don't have a time zone setting yet; CollectAm's are in Nigeria.
 * Event times people type ("19:30") are read in this zone.
 */
export const BUSINESS_TIME_ZONE = "Africa/Lagos";

/** How far `timeZone` is ahead of UTC at `at`, in milliseconds. */
function zoneOffset(at: Date, timeZone: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      day: "2-digit",
      hour: "2-digit",
      hourCycle: "h23",
      minute: "2-digit",
      month: "2-digit",
      second: "2-digit",
      timeZone,
      year: "numeric",
    })
      .formatToParts(at)
      .map((part) => [part.type, part.value]),
  );
  const asUtc = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
    Number(parts.second),
  );
  return asUtc - at.getTime();
}

/**
 * Hours and minutes from "19:30", "19:30:00", "7:30 PM" or "7pm"; null when
 * it isn't a time.
 */
export function readClock(time: string): [number, number] | null {
  const clock =
    /^(\d{1,2})(?::(\d{2}))?(?::\d{2})?\s*(?:([ap])\.?m\.?)?$/i.exec(
      time.trim(),
    );
  if (!clock) return null;
  const meridiem = clock[3]?.toLowerCase();
  let hours = Number(clock[1]);
  const minutes = clock[2] ? Number(clock[2]) : 0;
  if (!(clock[2] || meridiem) || minutes > 59) return null;
  if (meridiem) {
    if (hours < 1 || hours > 12) return null;
    hours = (hours % 12) + (meridiem === "p" ? 12 : 0);
  }
  return hours > 23 ? null : [hours, minutes];
}

/**
 * The moment an event happens, from a date ("2027-01-16") and an optional
 * time ("19:30") in the business's time zone. Without a time it can read,
 * noon. Null when the date isn't one.
 */
export function eventDateTime(
  date: string,
  time = "",
  timeZone = BUSINESS_TIME_ZONE,
): Date | null {
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim());
  if (!day) return null;
  const [hours, minutes] = readClock(time) ?? [12, 0];
  const guess = new Date(
    Date.UTC(
      Number(day[1]),
      Number(day[2]) - 1,
      Number(day[3]),
      hours,
      minutes,
    ),
  );
  // Date.UTC rolls 2027-13-40 over into 2028; that's not a real date.
  if (
    Number.isNaN(guess.getTime()) ||
    guess.getUTCMonth() !== Number(day[2]) - 1 ||
    guess.getUTCDate() !== Number(day[3])
  ) {
    return null;
  }
  return new Date(guess.getTime() - zoneOffset(guess, timeZone));
}

/** "Sat 16 Jan 2027, 19:30" in the business's time zone. */
export function formatEventAt(
  at: Date | string,
  locale: string,
  timeZone = BUSINESS_TIME_ZONE,
) {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  }).format(new Date(at));
}
