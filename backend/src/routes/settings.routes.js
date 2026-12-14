import { Router } from 'express';
import { getSettings, updateSettings } from '../controllers/settings.controller.js';
import { requireAuth, requireRole, optionalAuth } from '../middleware/auth.js';
import { uploadLogo } from '../middleware/upload.js';

const router = Router();

// optionalAuth resolves req.agencyId for logged-in users while keeping public login branding safe
router.get('/', optionalAuth, getSettings);
router.patch('/', requireAuth, requireRole('ADMIN'), uploadLogo.single('logo'), updateSettings);

export default router;
