import { Settings } from '../models/Settings.js';
import { Agency } from '../models/Agency.js';
import { writeAuditLog } from '../services/audit.service.js';

const DEFAULT_PLATFORM_SETTINGS = {
  companyName: 'AeroDesk',
  tagline: 'Travel & Aviation Agency Management ERP',
  logoUrl: '',
  address: 'Dhaka, Bangladesh',
  phone: '+880 1700-000000',
  email: 'admin@aerodesk.com',
  website: 'https://aerodesk.app',
  currency: 'BDT'
};

const SAFE_LOGO_DATA_URI_RE = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i;

function isSafeLogoUrl(url) {
  if (!url) return true;
  if (SAFE_LOGO_DATA_URI_RE.test(url)) return true;
  if (url.startsWith('/uploads/') && !url.includes('..')) return true;
  if (url.startsWith('https://') || url.startsWith('http://')) return true;
  return false;
}

export async function getSettings(req, res, next) {
  try {
    if (!req.agencyId) {
      return res.json({ settings: { ...DEFAULT_PLATFORM_SETTINGS } });
    }

    let settings = await Settings.findOne({ agency: req.agencyId });
    if (!settings) {
      const agency = await Agency.findById(req.agencyId);
      settings = await Settings.create({
        agency: req.agencyId,
        companyName: agency?.name || 'AeroDesk Agency',
        tagline: DEFAULT_PLATFORM_SETTINGS.tagline,
        address: agency?.address || DEFAULT_PLATFORM_SETTINGS.address,
        phone: agency?.phone || DEFAULT_PLATFORM_SETTINGS.phone,
        email: agency?.email || DEFAULT_PLATFORM_SETTINGS.email,
        currency: DEFAULT_PLATFORM_SETTINGS.currency
      });
    }
    res.json({ settings });
  } catch (err) {
    next(err);
  }
}

export async function updateSettings(req, res, next) {
  try {
    if (!req.agencyId) {
      return res.status(403).json({ message: 'Agency context is required to update settings.' });
    }

    let settings = await Settings.findOne({ agency: req.agencyId });
    if (!settings) {
      settings = new Settings({ agency: req.agencyId });
    }

    const before = settings.toObject();
    const { companyName, tagline, address, phone, email, website, currency, logoUrl, removeLogo } = req.body;

    if (companyName !== undefined) {
      const trimmedName = String(companyName).trim();
      if (!trimmedName) {
        return res.status(400).json({ message: 'Agency / Company Name is required.' });
      }
      settings.companyName = trimmedName;
    }
    if (tagline !== undefined) settings.tagline = String(tagline).trim();
    if (address !== undefined) settings.address = String(address).trim();
    if (phone !== undefined) settings.phone = String(phone).trim();
    if (email !== undefined) settings.email = String(email).trim().toLowerCase();
    if (website !== undefined) settings.website = String(website).trim();
    if (currency !== undefined) {
      const trimmedCurr = String(currency).trim().toUpperCase();
      if (trimmedCurr) settings.currency = trimmedCurr;
    }

    if (req.file) {
      settings.logoUrl = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`;
    } else if (removeLogo === true || removeLogo === 'true') {
      settings.logoUrl = '';
    } else if (logoUrl !== undefined) {
      const cleanedLogo = typeof logoUrl === 'string' ? logoUrl.trim() : '';
      if (!isSafeLogoUrl(cleanedLogo)) {
        return res.status(400).json({ message: 'Invalid logo URL format.' });
      }
      settings.logoUrl = cleanedLogo;
    }

    await settings.save();

    // If companyName was updated, also update Agency.name
    if (companyName !== undefined && settings.companyName) {
      await Agency.findByIdAndUpdate(req.agencyId, { name: settings.companyName });
    }

    await writeAuditLog({
      agency: req.agencyId,
      entityType: 'Settings',
      entityId: settings._id,
      action: 'UPDATE',
      performedBy: req.user._id,
      details: `Updated agency settings & branding (${settings.companyName})`,
      before,
      after: settings
    });

    res.json({ message: 'Settings updated successfully.', settings });
  } catch (err) {
    next(err);
  }
}
