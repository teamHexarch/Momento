import crypto from 'node:crypto';
import { tidy, lengthOf, LIMITS, GROUP_NAME_RE, GROUP_NAME_RULE } from '../utils/text.js';
import mongoose from 'mongoose';
import { config } from '../config/env.js';
import { Album } from '../models/Album.js';
import { Group } from '../models/Group.js';
import { GroupMember } from '../models/GroupMember.js';
import { GroupInvite } from '../models/GroupInvite.js';
import { User } from '../models/User.js';
import { dropGroupRows } from '../services/groupAccess.js';
import { avatarOf, AVATAR_FIELDS } from '../services/avatarService.js';
import { HttpError } from '../utils/httpError.js';
import { notify, unnotify } from '../services/notifyService.js';
import { Notification } from '../models/Notification.js';
import { albumSummaries } from './albumController.js';

// Friend groups. Every request starts from the logged-in user (requireVerified on the routes),
// then checks their GroupMember row for the group: outsiders get a 404, so group ids can't be
// probed, and members who aren't the owner get a 403 for owner-only actions.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const INVITE_DAYS = 30;
const firstName = (name) => (name || '').trim().split(/\s+/)[0] || 'Someone';

// ---- Invite links and QR codes ----
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from({ length: 10 }, () => CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)]).join('');
const cleanCode = (c) => String(c ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20);
// Gives a group its code (once), retrying on the rare clash
async function ensureCode(group) {
  for (let tries = 0; !group.inviteCode; tries++) {
    const code = newCode();
    try {
      const r = await Group.updateOne({ _id: group._id, inviteCode: { $exists: false } }, { $set: { inviteCode: code } });
      group.inviteCode = r.modifiedCount ? code : (await Group.findById(group._id, 'inviteCode'))?.inviteCode;
    } catch (err) {
      if (err.code !== 11000 || tries >= 5) throw err;
    }
  }
  return group.inviteCode;
}
// A new code: the old link and QR code stop working. also: other changes to save in the same step
async function changeCode(group, also = {}) {
  for (let tries = 0; ; tries++) {
    const code = newCode();
    try { await Group.updateOne({ _id: group._id }, { $set: { inviteCode: code }, ...also }); group.inviteCode = code; return; } catch (err) { if (err.code !== 11000 || tries >= 5) throw err; }
  }
}
const notFound = () => new HttpError(404, 'Group not found.');
const removedFrom = () => new HttpError(403, 'You were removed from this group. Only the person who made it can let you back in.', 'GROUP_REMOVED');
const wasRemoved = (group, userId) => !!group.removed?.some((id) => id.equals(userId));

// Puts someone in a group; false if they were in it already. Anyone the owner removed is refused. Looked up again
// afterwards, so a request that began before they were removed can't put them back.
async function putIn(group, userId) {
  if (wasRemoved(group, userId)) throw removedFrom();
  let added = false;
  try {
    added = !!(await GroupMember.updateOne({ group: group._id, user: userId }, { $setOnInsert: { role: 'member' } }, { upsert: true })).upsertedCount;
  } catch (err) {
    if (err.code !== 11000) throw err;   // (two taps at once: they're in)
  }
  if (await Group.exists({ _id: group._id, removed: userId })) {
    await GroupMember.deleteOne({ group: group._id, user: userId, role: 'member' });
    throw removedFrom();
  }
  return added;
}

// saved: the group's name today, when renaming. A name saved before the rule is still accepted as it is.
function readName(body, saved) {
  const name = tidy(body?.name).normalize('NFC');
  if (!name) throw new HttpError(400, 'Give the group a name.');
  if (lengthOf(name) > LIMITS.title) throw new HttpError(400, `Keep the name to ${LIMITS.title} characters.`, 'TEXT_TOO_LONG', { max: LIMITS.title });
  if (name !== saved && !GROUP_NAME_RE.test(name)) throw new HttpError(400, GROUP_NAME_RULE, 'NAME_INVALID');
  return name;
}

// The group and the caller's row in it, or a 404
async function memberOf(req, groupId = req.params.id) {
  if (!mongoose.isValidObjectId(groupId)) throw notFound();
  const [group, me] = await Promise.all([Group.findById(groupId), GroupMember.findOne({ group: groupId, user: req.user._id })]);
  if (!group || !me) throw notFound();
  return { group, me };
}
async function ownerOf(req) {
  const found = await memberOf(req);
  if (found.me.role !== 'owner') throw new HttpError(403, 'Only the person who made the group can do that.');
  return found;
}

// A group as its members see it: people, invites still waiting, and the shared albums
const view = async (group, userId) => (await views([group], userId))[0];
// Several at once: the same few queries however many groups there are (audit BE-13). Each sort ends with _id: rows with
// the same time, date or name have no fixed order without it, and a list and one group alone could differ
async function views(groups, userId) {
  if (!groups.length) return [];
  const ids = groups.map((g) => g._id);
  const [members, invites, albums, owned] = await Promise.all([
    GroupMember.find({ group: { $in: ids } }).sort({ createdAt: 1, _id: 1 }).populate('user', AVATAR_FIELDS),
    GroupInvite.find({ group: { $in: ids }, expiresAt: { $gt: new Date() } }).sort({ createdAt: 1, _id: 1 }).populate('invitedBy', 'name'),
    // (an album whose host removed this person isn't shown to them)
    Album.find({ group: { $in: ids }, removed: { $ne: userId } }).sort({ date: -1, _id: -1 }),
    // Who each group's owner removed, for the owner only: they can allow them back
    User.find({ _id: { $in: groups.filter((g) => g.owner?.equals(userId)).flatMap((g) => g.removed || []) } }, AVATAR_FIELDS).sort({ name: 1, _id: 1 }),
  ]);
  const summaries = new Map((await albumSummaries(albums, userId)).map((a) => [String(a.id), a]));
  const of = (rows, group) => rows.filter((r) => r.group.equals(group._id));
  return Promise.all(groups.map((g) => viewOf(g, userId, { members: of(members, g), invites: of(invites, g),
    albums: of(albums, g).map((a) => summaries.get(a.id)), people: owned })));
}
async function viewOf(group, userId, { members, invites, albums, people }) {
  const me = members.find((m) => m.user?._id.equals(userId));
  const owner = me?.role === 'owner';
  const removed = owner ? people.filter((u) => wasRemoved(group, u._id)) : [];
  return {
    id: group.id,
    name: group.name,
    role: me?.role || 'member',
    // The invite link's code, for members to share as a link or QR code
    inviteCode: me ? await ensureCode(group) : undefined,
    members: members.filter((m) => m.user).map((m) => ({
      id: m.user.id,
      name: m.user._id.equals(userId) ? 'You' : (m.user.name || '').trim() || 'Someone',
      you: m.user._id.equals(userId),
      avatarUrl: avatarOf(m.user),
      role: m.role,
      since: m.createdAt,
    })),
    invites: invites.map((i) => ({
      id: i.id,
      email: i.email,
      by: i.invitedBy?._id.equals(userId) ? 'you' : firstName(i.invitedBy?.name),
      canCancel: owner || !!i.invitedBy?._id.equals(userId),
      at: i.createdAt,
    })),
    ...(owner && { removed: removed.map((u) => ({ id: u.id, name: (u.name || '').trim() || 'Someone', avatarUrl: avatarOf(u) })) }),
    albums,
  };
}


// Takes someone out of a group: albums they host leave the group with them, and the rows that
// remembered what they hid in the group's albums are cleared
async function takeOut(groupId, userId) {
  const shared = await Album.find({ group: groupId }, '_id host');
  const theirs = shared.filter((a) => a.host.equals(userId)).map((a) => a._id);
  if (theirs.length) {
    await Album.updateMany({ _id: { $in: theirs } }, { $unset: { group: 1 } });
    await dropGroupRows({ album: { $in: theirs } });
  }
  await dropGroupRows({ user: userId, album: { $in: shared.map((a) => a._id) } });
  await GroupMember.deleteOne({ group: groupId, user: userId });
}

// Deletes a group; its albums stay with their hosts
async function deleteGroup(group) {
  const shared = await Album.find({ group: group._id }, '_id');
  await Album.updateMany({ group: group._id }, { $unset: { group: 1 } });
  await Promise.all([
    dropGroupRows({ album: { $in: shared.map((a) => a._id) } }),
    GroupMember.deleteMany({ group: group._id }),
    GroupInvite.deleteMany({ group: group._id }),
    Notification.deleteMany({ group: group._id }),
  ]);
  await group.deleteOne();
}

// When an account is deleted: groups it made go, and it leaves the rest
export async function deleteGroupsOf(user) {
  for (const g of await Group.find({ owner: user._id })) await deleteGroup(g);
  for (const m of await GroupMember.find({ user: user._id })) await takeOut(m.group, user._id);
  await GroupInvite.deleteMany({ $or: [{ invitedBy: user._id }, { email: user.email }] });
  await Group.updateMany({ removed: user._id }, { $pull: { removed: user._id } });
}

// ---- Groups ----

// Your groups, and invites waiting for you
export async function list(req, res) {
  const mine = await GroupMember.find({ user: req.user._id }).sort({ createdAt: 1, _id: 1 });
  const groups = await Group.find({ _id: { $in: mine.map((m) => m.group) } });
  const order = new Map(mine.map((m, i) => [String(m.group), i]));
  groups.sort((a, b) => order.get(a.id) - order.get(b.id));
  // Only for a confirmed address: anyone can sign up with an email they don't own
  const waiting = req.user.emailVerified
    ? await GroupInvite.find({ email: req.user.email, expiresAt: { $gt: new Date() }, group: { $nin: groups.map((g) => g._id) } })
      .sort({ createdAt: -1 }).limit(20).populate('group').populate('invitedBy', 'name')
    : [];
  const live = waiting.filter((i) => i.group);
  const [memberCounts, albumCounts] = await Promise.all([
    GroupMember.aggregate([{ $match: { group: { $in: live.map((i) => i.group._id) } } }, { $group: { _id: '$group', n: { $sum: 1 } } }]),
    Album.aggregate([{ $match: { group: { $in: live.map((i) => i.group._id) } } }, { $group: { _id: '$group', n: { $sum: 1 } } }]),
  ]);
  const count = (rows) => new Map(rows.map((r) => [String(r._id), r.n]));
  const people = count(memberCounts), albums = count(albumCounts);
  res.json({
    groups: await views(groups, req.user._id),
    invites: live.map((i) => ({
      id: i.id,
      group: { id: i.group.id, name: i.group.name },
      by: firstName(i.invitedBy?.name),
      members: people.get(i.group.id) || 0,
      albums: albums.get(i.group.id) || 0,
      at: i.createdAt,
    })),
  });
}

export async function create(req, res) {
  const name = readName(req.body);
  if (await GroupMember.countDocuments({ user: req.user._id }) >= 50) throw new HttpError(400, 'You’re in 50 groups already. Leave one to make another.');
  const group = await Group.create({ name, owner: req.user._id, inviteCode: newCode() });
  await GroupMember.create({ group: group._id, user: req.user._id, role: 'owner' });
  res.status(201).json({ group: await view(group, req.user._id) });
}

// GET /api/groups/preview/:code  What a group link is for, before joining (no login needed)
export async function preview(req, res) {
  const group = await Group.findOne({ inviteCode: cleanCode(req.params.code) });
  if (!group || cleanCode(req.params.code).length < 8) throw new HttpError(404, 'This group link no longer works. Ask for a new one.');
  if (req.user && wasRemoved(group, req.user._id)) throw removedFrom();
  const [members, albums, owner, me] = await Promise.all([
    GroupMember.countDocuments({ group: group._id }),
    Album.countDocuments({ group: group._id }),
    User.findById(group.owner, 'name'),
    req.user ? GroupMember.exists({ group: group._id, user: req.user._id }) : null,
  ]);
  res.json({ group: { id: group.id, name: group.name, by: firstName(owner?.name), members, albums }, signedIn: !!req.user, member: !!me });
}

// POST /api/groups/join  { code }  Joins with the link or QR code (already in it: nothing changes)
export async function joinByCode(req, res) {
  const code = cleanCode(req.body?.code);
  const group = code.length >= 8 && await Group.findOne({ inviteCode: code });
  if (!group) throw new HttpError(404, 'This group link no longer works. Ask for a new one.');
  let already = !!(await GroupMember.exists({ group: group._id, user: req.user._id }));
  if (!already) {
    if (await GroupMember.countDocuments({ user: req.user._id }) >= 50) throw new HttpError(400, 'You’re in 50 groups already. Leave one to join another.');
    already = !(await putIn(group, req.user._id));
    // An invite to them for this group is answered now
    await GroupInvite.deleteMany({ group: group._id, email: req.user.email });
    await unnotify({ user: req.user._id, type: 'invite', group: group._id });
  }
  res.status(already ? 200 : 201).json({ already, group: await view(group, req.user._id) });
}

// POST /api/groups/:id/invite-link  The owner makes a new link: the old link and QR code stop working
export async function resetLink(req, res) {
  const { group } = await ownerOf(req);
  await changeCode(group);
  const { audit } = await import('../services/auditService.js');
  await audit('group.link-reset', { req, target: group._id });
  res.json({ group: await view(group, req.user._id) });
}

export async function show(req, res) {
  const { group } = await memberOf(req);
  res.json({ group: await view(group, req.user._id) });
}

export async function rename(req, res) {
  const { group } = await ownerOf(req);
  group.name = readName(req.body, group.name);
  await group.save();
  res.json({ group: await view(group, req.user._id) });
}

export async function remove(req, res) {
  const { group } = await ownerOf(req);
  await deleteGroup(group);
  res.json({ ok: true });
}

// ---- Invites ----

// Any member can invite someone by email; it waits on their Groups page. Someone the owner removed can only be
// invited by the owner, which lets them back in
export async function invite(req, res) {
  const { group, me } = await memberOf(req);
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 254) throw new HttpError(400, 'Enter an email address like name@example.com.');
  if (!req.user.emailVerified) throw new HttpError(403, 'Confirm your email first: we sent you a link when you signed up (My albums can send it again).');
  const existing = await User.findOne({ email }, '_id');
  if (existing && await GroupMember.exists({ group: group._id, user: existing._id })) {
    throw new HttpError(400, existing._id.equals(req.user._id) ? 'You’re in this group already.' : 'They’re in this group already.');
  }
  const back = existing && wasRemoved(group, existing._id);
  if (back && me.role !== 'owner') throw new HttpError(403, 'They were removed from this group. Only the person who made it can invite them back.');
  if (await GroupInvite.countDocuments({ group: group._id }) >= 100) throw new HttpError(400, 'This group has a lot of invites waiting. Take some back first.');
  const made = await GroupInvite.findOneAndUpdate(
    { group: group._id, email },
    { invitedBy: req.user._id, expiresAt: new Date(Date.now() + INVITE_DAYS * 86400000) },
    { upsert: true, setDefaultsOnInsert: true, returnDocument: 'after', includeResultMetadata: true },
  );
  // Checked again after adding it: if invites sent at the same moment went past 100, this one is taken back
  if (!made.lastErrorObject?.updatedExisting && await GroupInvite.countDocuments({ group: group._id }) > 100) {
    await GroupInvite.deleteOne({ _id: made.value._id });
    throw new HttpError(400, 'This group has a lot of invites waiting. Take some back first.');
  }
  if (back) await Group.updateOne({ _id: group._id }, { $pull: { removed: existing._id } });
  // Someone with a confirmed account at that address also gets it in their inbox ("Needs you")
  const invitee = existing && await User.findOne({ _id: existing._id, emailVerified: true }, '_id');
  if (invitee) await notify({ user: invitee._id, type: 'invite', actor: req.user._id, group: group._id });
  // No email is sent: people join with the group's link or QR code. An invite to someone who already has
  // an account just waits in their inbox ("Needs you")
  res.status(201).json({ group: await view(group, req.user._id) });
}

// The owner, or whoever sent it, can take an invite back
export async function cancelInvite(req, res) {
  const { group, me } = await memberOf(req);
  if (!mongoose.isValidObjectId(req.params.inviteId)) throw new HttpError(404, 'Invite not found.');
  const inv = await GroupInvite.findOne({ _id: req.params.inviteId, group: group._id });
  if (!inv) throw new HttpError(404, 'Invite not found.');
  if (me.role !== 'owner' && !inv.invitedBy.equals(req.user._id)) throw new HttpError(403, 'Only the person who sent it or the group’s owner can take it back.');
  await inv.deleteOne();
  const invitee = await User.findOne({ email: inv.email }, '_id');
  if (invitee) await unnotify({ user: invitee._id, type: 'invite', group: group._id });
  res.json({ group: await view(group, req.user._id) });
}

// An invite is valid only for the person it was sent to (confirmed address), for this group,
// while the group still exists and before it expires
async function inviteFor(req) {
  const id = req.params.inviteId;
  if (!req.user.emailVerified || !mongoose.isValidObjectId(id)) throw new HttpError(404, 'Invite not found.');
  const inv = await GroupInvite.findOne({ _id: id, email: req.user.email, expiresAt: { $gt: new Date() } });
  const group = inv && await Group.findById(inv.group);
  if (!group) throw new HttpError(404, 'That invite has expired or was taken back.');
  return { inv, group };
}

export async function accept(req, res) {
  const { inv, group } = await inviteFor(req);
  // One membership per person per group: accepting twice (or two taps at once) changes nothing
  await putIn(group, req.user._id);
  await inv.deleteOne();
  await unnotify({ user: req.user._id, type: 'invite', group: group._id });
  res.json({ group: await view(group, req.user._id) });
}

export async function decline(req, res) {
  const { inv } = await inviteFor(req);
  await inv.deleteOne();
  await unnotify({ user: req.user._id, type: 'invite', group: inv.group });
  res.json({ ok: true });
}

// ---- People ----

// DELETE /:id/members/me: leave. DELETE /:id/members/:userId: the owner removes someone.
export async function removeMember(req, res) {
  const self = req.params.userId === 'me' || req.params.userId === req.user.id;
  const { group, me } = await memberOf(req);
  if (self) {
    if (me.role === 'owner') throw new HttpError(400, 'You made this group. Delete it instead, or it would have no one to look after it.');
    await takeOut(group._id, req.user._id);
    return res.json({ ok: true });
  }
  if (me.role !== 'owner') throw new HttpError(403, 'Only the person who made the group can remove people.');
  if (!mongoose.isValidObjectId(req.params.userId)) throw new HttpError(404, 'They’re not in this group.');
  if (!(await GroupMember.exists({ group: group._id, user: req.params.userId }))) throw new HttpError(404, 'They’re not in this group.');
  // They know the link, so it changes, and they're remembered so that a newer link doesn't let them in either.
  // Before taking them out: a join they send at this moment is then refused (see putIn)
  const gone = new mongoose.Types.ObjectId(req.params.userId);
  await changeCode(group, { $addToSet: { removed: gone } });
  await takeOut(group._id, gone);
  await dropInvitesOf(group, gone);
  res.json({ group: await view(await Group.findById(group._id), req.user._id) });
}

// Takes back the invites waiting for someone who was removed, and the ones they sent
async function dropInvitesOf(group, userId) {
  const user = await User.findById(userId, 'email');
  const waiting = await GroupInvite.find({ group: group._id, $or: [{ invitedBy: userId }, ...(user ? [{ email: user.email }] : [])] });
  if (!waiting.length) return;
  await GroupInvite.deleteMany({ _id: { $in: waiting.map((i) => i._id) } });
  for (const u of await User.find({ email: { $in: waiting.map((i) => i.email) } }, '_id')) await unnotify({ user: u._id, type: 'invite', group: group._id });
}

// DELETE /:id/removed/:userId: the owner allows someone they removed to join again (with the link, like anyone else)
export async function allowBack(req, res) {
  const { group } = await ownerOf(req);
  const id = req.params.userId;
  if (!mongoose.isValidObjectId(id) || !wasRemoved(group, id)) throw new HttpError(404, 'They’re not on the removed list.');
  await Group.updateOne({ _id: group._id }, { $pull: { removed: id } });
  res.json({ group: await view(await Group.findById(group._id), req.user._id) });
}

