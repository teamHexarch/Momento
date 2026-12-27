// "At most N each", kept even when several requests come at the same moment (audit BE-11): each row takes a numbered place,
// 0 to max - 1, and a unique index on { round, user, slot } lets only one row have it.
// Returns the new row, or null when all places are taken. Rows from before places were numbered count too.
export async function createInSlot(Model, { round, user, ...rest }, max) {
  for (;;) {
    const rows = await Model.find({ round, user }, 'slot').lean();
    if (rows.length >= max) return null;
    const taken = new Set(rows.map((r) => r.slot)), unnumbered = rows.filter((r) => r.slot == null).length;
    let slot = 0;
    while (taken.has(slot)) slot++;
    if (slot >= max - unnumbered) return null;
    try { return await Model.create({ ...rest, round, user, slot }); }
    // Someone took that place in the meantime: look again (each time round, one more place is really taken)
    catch (error) { if (error.code !== 11000 || !error.keyPattern?.slot) throw error; }
  }
}
