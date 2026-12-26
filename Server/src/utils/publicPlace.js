// What people who haven't joined may see of where an event is: a venue's name, never a street address (audit L5, BE-02).
// The event forms can put an address in `place` in two ways: the venue's own address (cut to 60 letters) when the venue
// has no name, or a house address as the venue's name ("13 Example Road"), which is what an address search gives.
// A name that only looks like a house address ("3 Monkeys Bar") is left out too: better hidden than someone's home shown.
const HOUSE = /^(?:(?:unit|flat|apt|apartment|suite|level|no)\.?\s*)?\d+[a-z]?(?:\s*[/-]\s*\d+[a-z]?)?,?\s+\p{L}/iu;

export function publicPlace({ place, venue }) {
  if (!place) return '';
  const address = venue?.address;
  if (address && [address, address.slice(0, 60).trim()].includes(place)) return '';
  return HOUSE.test(place.trim()) ? '' : place;
}
