const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const ApiError = require('../utils/ApiError');

const ROOT = path.join(__dirname, '..', '..', 'uploads');
// private/ is NOT served statically (ID proofs are sensitive)
const DEST = { profilePhoto: 'public/profile', idProofFile: 'private/idproof', photos: 'public/feedback' };

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(ROOT, DEST[file.fieldname] || 'public/misc');
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${path.extname(file.originalname).toLowerCase()}`),
});

const fileFilter = (req, file, cb) => {
  const okImage = /^image\/(jpe?g|png|webp)$/.test(file.mimetype);
  const okPdf = file.fieldname === 'idProofFile' && file.mimetype === 'application/pdf';
  okImage || okPdf ? cb(null, true) : cb(new ApiError(400, 'Only JPG/PNG/WEBP images (or PDF for ID proof) are allowed'));
};

module.exports = multer({ storage, fileFilter, limits: { fileSize: 5 * 1024 * 1024 } });
module.exports.ROOT = ROOT;
