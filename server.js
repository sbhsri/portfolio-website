const app = require('./app');
const db = require('./db');

const PORT = process.env.PORT || 5050;
const CLOUD_NAME = (process.env.CLOUDINARY_CLOUD_NAME || '').trim();
const HAS_CLOUDINARY = Boolean(
  CLOUD_NAME && (process.env.CLOUDINARY_API_KEY || '').trim() && (process.env.CLOUDINARY_API_SECRET || '').trim()
);

app.listen(PORT, '127.0.0.1', async () => {
  await db.ensureInitialized();
  console.log(`Portfolio server running at http://127.0.0.1:${PORT}`);
  console.log(`Admin panel available at http://127.0.0.1:${PORT}/admin`);
  console.log(`Database: ${db.DB_MODE} (${db.dbUrl})`);
  console.log(
    HAS_CLOUDINARY
      ? `Media storage: Cloudinary (cloud: ${CLOUD_NAME}, folder: ${process.env.CLOUDINARY_FOLDER || 'shubhansh-portfolio'})`
      : 'Media storage: Local fallback (public/uploads/).'
  );
});
