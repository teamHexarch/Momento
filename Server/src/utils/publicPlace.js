// What people who haven't joined may see of where an event is: a venue's name, never a street address (audit L5, BE-02).
// The event forms can put an address in `place`: the venue's own address (cut to 60 letters) when the venue has no name,
// a house address as the venue's name ("13 Example Road", what an address search gives), or whatever the host typed.
// Nothing says which it is, so anything that looks like an address is left out. That hides a few real names too
// ("3 Monkeys Bar"): better than showing where someone lives.
const plain = (s) => String(s || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
// A number and then a word, anywhere: "13 example road", "unit 4 13a example road", "the hall 12 example road"
const HOUSE = /(?:^| )\p{L}?\d+\p{L}? \p{L}/u;

export function publicPlace({ place, venue }) {
  const name = plain(place), address = plain(venue?.address);
  if (!name || HOUSE.test(name)) return '';
  if (address && (name === address || name === plain(venue.address.slice(0, 60)))) return '';
  // The number after the street ("Beispielstraße 12"), when the venue's address says the same
  if (/\d/.test(name) && ` ${address} `.includes(` ${name} `)) return '';
  return place;
}
