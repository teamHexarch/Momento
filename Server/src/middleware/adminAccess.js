import { HttpError } from '../utils/httpError.js';
import { ADMIN_COOKIE, cookieOptions, readPass, staffForUser, isSharedAccount } from '../services/adminStaffService.js';

// /api/admin is for the admin team only (models/AdminStaff.js: at most 6 people).
// 1. requireTeamAccount: signed in, email confirmed, and that email has an active slot. Anyone else gets a plain 404,
//    so these addresses don't even appear to exist. A suspended account is refused too, except the shared staff account:
//    one hold on a photo it added would lock out the whole team (a person on it is stopped by revoking their slot).
// 2. requireAdminCode: a valid 4-hour pass from entering their own code (POST /api/admin/verify-code), else
//    403 ADMIN_CODE_REQUIRED. Puts the person on req.admin ({ slot, name, email, role }) so every action is logged
//    against them (services/auditService.js, models/AdminAuditLog.js). Responses are never cached.
// 3. requireOwner: owners only (managing the team, the emergency switches, signing everyone out, lifting a legal hold's
//    suspension), and only with their authenticator app set up: these need more than a code typed on the shared account.
export async function requireTeamAccount(req, res, next) {
  res.set('Cache-Control', 'private, no-store');
  if (!req.user?.emailVerified) return next(new HttpError(404, 'Not found.'));
  const staff = await staffForUser(req.user);
  if (!staff || (req.user.suspendedAt && !isSharedAccount(req.user))) return next(new HttpError(404, 'Not found.'));
  req.teamMember = staff;
  next();
}

export async function requireAdminCode(req, res, next) {
  const pass = await readPass(req.cookies?.[ADMIN_COOKIE], req.user);
  if (!pass) {
    if (req.cookies?.[ADMIN_COOKIE]) res.clearCookie(ADMIN_COOKIE, { ...cookieOptions(), maxAge: undefined });
    return next(new HttpError(403, 'Enter your 6-character admin code to continue.', 'ADMIN_CODE_REQUIRED'));
  }
  const { staff } = pass;
  req.admin = { slot: staff.slot, name: staff.name, email: staff.email, role: staff.role, passId: pass.passId, expiresAt: pass.expiresAt,
    totp: pass.mfa };
  // Older code reads the person from req.dev (the earlier Dev Mode): same person, same session id
  req.dev = { reviewerLabel: staff.name, sessionId: pass.passId, reviewerId: staff._id };
  next();
}

export function requireOwner(req, res, next) {
  next(notOwner(req));
}
// Why this person can't do an owner's action (an HttpError), or undefined when they can
export function notOwner(req) {
  if (req.admin?.role !== 'owner') return new HttpError(403, 'Only an owner can do this.', 'ADMIN_OWNER_ONLY');
  if (!req.admin.totp) return new HttpError(403, 'Set up your authenticator app first (npm run admin-team -- totp <slot> on the server).', 'ADMIN_TOTP_SETUP_NEEDED');
}
