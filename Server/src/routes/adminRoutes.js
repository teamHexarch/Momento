import { Router } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { requireTeamAccount, requireAdminCode, requireOwner } from '../middleware/adminAccess.js';
import { logAdmin } from '../services/adminStaffService.js';
import { dbStore } from '../utils/dbLimit.js';
import * as admin from '../controllers/adminController.js';
import * as access from '../controllers/adminAccessController.js';

// The admin team only (at most 6 people, models/AdminStaff.js). Anyone else gets a plain 404 (requireTeamAccount).
// Everything except the session check and entering the code also needs the person's own code (requireAdminCode,
// 403 ADMIN_CODE_REQUIRED), so each action is logged against them.
export const adminRoutes = Router();
adminRoutes.use(requireTeamAccount);
adminRoutes.use(rateLimit({ windowMs: 10 * 60000, limit: 300, keyGenerator: (req) => 'staff:' + req.user.id, standardHeaders: 'draft-8', legacyHeaders: false }));

// Entering the code: 5 wrong tries in 15 minutes, per IP address and per email, locks it until the 15 minutes are up
const codeLock = (name, key) => rateLimit({
  store: dbStore(name),   // (in the database: a restart doesn't forget it)
  windowMs: 15 * 60000, limit: 5, skipSuccessfulRequests: true, keyGenerator: key, standardHeaders: 'draft-8', legacyHeaders: false,
  handler: async (req, res) => {
    await logAdmin('code.locked-out', { req, staff: req.teamMember });
    res.status(429).json({ error: 'Too many wrong codes. Wait 15 minutes, then try again.', code: 'ADMIN_CODE_LOCKED' });
  },
});
const lockByIp = codeLock('admin-code-ip', (req) => ipKeyGenerator(req.ip));
// (per account: on the shared staff account the whole team shares this one)
const lockByAccount = codeLock('admin-code-account', (req) => req.user.id);

adminRoutes.get('/session', access.session);
adminRoutes.post('/verify-code', lockByIp, lockByAccount, access.verifyCode);
adminRoutes.post('/lock', access.lock);

adminRoutes.use(requireAdminCode);
// Moderation, reports and takedowns
adminRoutes.get('/reports', admin.reports);
adminRoutes.get('/reports/:id/preview', admin.reportPreview);
adminRoutes.post('/reports/:id/dismiss', admin.dismissReport);
adminRoutes.post('/photos/:id/takedown', admin.takedown);
adminRoutes.post('/contest-entries/:id/takedown', admin.takedownEntry);
adminRoutes.post('/contest-entries/:id/legal-hold', admin.legalHoldEntry);
// Legal hold (suspected CSAM or a police request): docs/legal/csam-procedure.md
adminRoutes.post('/photos/:id/legal-hold', admin.legalHoldPhoto);
adminRoutes.post('/moderation/:id/legal-hold', admin.legalHoldUpload);
adminRoutes.get('/legal-holds', admin.legalHolds);
// The beta's numbers (totals only): GET /api/admin/beta-numbers?days=7
adminRoutes.get('/beta-numbers', admin.betaNumbersView);
adminRoutes.post('/legal-holds/:id/reported', admin.legalHoldReported);
adminRoutes.post('/legal-holds/:id/release', requireOwner, admin.legalHoldRelease);
adminRoutes.delete('/comments/:id', admin.removeComment);
adminRoutes.post('/pictures', admin.findPictures);
adminRoutes.get('/users/:id/avatar', admin.userAvatar);
adminRoutes.delete('/albums/:id/cover', admin.removeAlbumCover);
adminRoutes.delete('/users/:id/avatar', admin.removeUserAvatar);
adminRoutes.post('/users/:id/unsuspend', admin.unsuspend);
adminRoutes.get('/moderation', admin.decisions);
adminRoutes.get('/moderation-status', admin.moderationStatus);
adminRoutes.get('/moderation/:id/preview', admin.moderationPreview);
adminRoutes.post('/moderation/:id/reveal', admin.reveal);
adminRoutes.get('/moderation/:id', admin.decisionStatus);
adminRoutes.post('/moderation/:id', admin.decide);
// The emergency controls: owners only (security audit M7); everyone on the team can see how they're set
adminRoutes.get('/switches', admin.getSwitches);
adminRoutes.patch('/switches', requireOwner, admin.setSwitches);
adminRoutes.post('/sessions/revoke-all', requireOwner, admin.revokeAll);
// The team (owners)
adminRoutes.get('/team', requireOwner, access.team);
adminRoutes.put('/team/:slot', requireOwner, access.assign);
adminRoutes.post('/team/:slot/rotate', requireOwner, access.rotate);
adminRoutes.delete('/team/:slot', requireOwner, access.revoke);
adminRoutes.get('/audit', requireOwner, access.auditLog);

// Choosing your own code from the emailed one-time link (no sign-in; mounted at /api/admin-setup in app.js).
// 20 requests in 15 minutes per IP address, on top of the link's own 5 tries.
export const adminSetupRoutes = Router();
adminSetupRoutes.use(rateLimit({ store: dbStore('admin-setup'), windowMs: 15 * 60000, limit: 20, keyGenerator: (req) => ipKeyGenerator(req.ip), standardHeaders: 'draft-8', legacyHeaders: false,
  message: { error: 'Too many tries. Wait 15 minutes, then try again.' } }));
adminSetupRoutes.get('/:token', access.setupInfo);
adminSetupRoutes.post('/:token', access.setupChoose);
