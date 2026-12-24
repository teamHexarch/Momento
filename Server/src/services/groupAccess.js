import { GroupMember } from '../models/GroupMember.js';
import { Membership } from '../models/Membership.js';

// Friend-group access, looked up live on every request: a person can see and add to an album
// shared with a group only while they have a GroupMember row for that group. Nothing is copied
// into album memberships, so leaving or being removed takes access away at once.

// Whether the host removed this person from the album (the album has to be loaded with its `removed` list)
export const wasRemoved = (userId, album) => !!album?.removed?.some((id) => id.equals(userId));

// Whether this person is in the group the album is shared with (and wasn't removed from the album itself)
export async function hasGroupAccess(userId, album) {
  if (!album?.group || wasRemoved(userId, album)) return false;
  return !!(await GroupMember.exists({ group: album.group, user: userId }));
}

// The people an album's friend group brings in: everyone in the group, except anyone the host removed from the album
export async function groupPeopleOf(album, filter = {}) {
  if (!album?.group) return [];
  return GroupMember.find({ group: album.group, ...filter, $nor: [{ user: { $in: album.removed || [] } }] }, 'user').lean();
}

// The groups this person is in
export async function groupIdsOf(userId) {
  return (await GroupMember.find({ user: userId }, 'group')).map((g) => g.group);
}

// Clears the "what I've hidden" rows group members keep for albums they no longer reach through
// a group (they never granted access; this just tidies up)
export async function dropGroupRows(filter) {
  await Membership.deleteMany({ ...filter, via: 'group' });
}
