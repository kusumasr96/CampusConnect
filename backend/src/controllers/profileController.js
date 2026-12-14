const db = require('../db');
const { uploadBuffer, deleteAsset } = require('../utils/cloudinary');

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const isValidImage = (file) => {
  const buffer = file.buffer;
  if (file.mimetype === 'image/jpeg') {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (file.mimetype === 'image/png') {
    return buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  if (file.mimetype === 'image/gif') {
    return /^GIF8[79]a$/.test(buffer.subarray(0, 6).toString('ascii'));
  }
  return file.mimetype === 'image/webp' &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';
};

exports.getUserProfile = async (req, res) => {
  const { userId } = req.params;
  if (!uuidPattern.test(userId || '')) {
    return res.status(400).json({ error: 'Invalid user ID' });
  }

  const visibleRoles = req.user.role === 'Admin'
    ? ['Student', 'Teacher']
    : req.user.role === 'Teacher'
      ? ['Student']
      : [];
  if (visibleRoles.length === 0) {
    return res.status(403).json({ error: 'You are not allowed to view this profile' });
  }

  try {
    const result = await db.query(
      `SELECT u.id, u.username, u.college_email, u.role, u.avatar_url, u.bio, u.created_at,
              COALESCE(u.section, ar.section) AS section,
              COALESCE(u.semester, ar.semester) AS semester,
              u.year_of_joining
       FROM users u
       LEFT JOIN authorized_records ar ON ar.id = u.record_id
       WHERE u.id = $1
         AND (u.is_active = TRUE OR $3 = 'Admin')
         AND u.role = ANY($2::text[])`,
      [userId, visibleRoles, req.user.role]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Profile not found' });
    }
    return res.json(result.rows[0]);
  } catch (error) {
    console.error('User Profile View Error:', error);
    return res.status(500).json({ error: 'Failed to fetch user profile' });
  }
};

exports.getMe = async (req, res) => {
  try {
    const result = await db.query(
      `SELECT u.id, u.username, u.college_email, u.role, u.avatar_url, u.bio, u.created_at,
              COALESCE(u.section, ar.section) AS section,
              COALESCE(u.semester, ar.semester) AS semester,
              u.year_of_joining
       FROM users u
       LEFT JOIN authorized_records ar ON ar.id = u.record_id
       WHERE u.id = $1 AND u.is_active = TRUE`,
      [req.user.id]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Profile not found' });
    }
    return res.json(result.rows[0]);
  } catch (error) {
    console.error('Profile Fetch Error:', error);
    return res.status(500).json({ error: 'Failed to fetch profile' });
  }
};

exports.updateStudentProfile = async (req, res) => {
  const { username, section, semester, yearOfJoining } = req.body;
  const normalizedUsername = typeof username === 'string' ? username.trim() : '';
  if (!normalizedUsername || normalizedUsername.length > 50) {
    return res.status(400).json({ error: 'Username must contain between 1 and 50 characters' });
  }
  if (section !== undefined && (typeof section !== 'string' || section.trim().length > 10)) {
    return res.status(400).json({ error: 'Section must contain 10 characters or fewer' });
  }

  const normalizedSemester = semester === '' || semester === null || semester === undefined
    ? null
    : Number(semester);
  if (normalizedSemester !== null && (!Number.isInteger(normalizedSemester) || normalizedSemester < 1 || normalizedSemester > 8)) {
    return res.status(400).json({ error: 'Semester must be a whole number from 1 to 8' });
  }

  const normalizedYear = yearOfJoining === '' || yearOfJoining === null || yearOfJoining === undefined
    ? null
    : Number(yearOfJoining);
  if (normalizedYear !== null && (!Number.isInteger(normalizedYear) || normalizedYear < 1900 || normalizedYear > 9999)) {
    return res.status(400).json({ error: 'Year of joining must be a valid four-digit year' });
  }

  try {
    const result = await db.query(
      `UPDATE users
       SET username = $1, section = $2, semester = $3, year_of_joining = $4
       WHERE id = $5 AND role = 'Student' AND is_active = TRUE
       RETURNING id, username, college_email, role, avatar_url, bio, created_at,
                 section, semester, year_of_joining`,
      [
        normalizedUsername,
        section === undefined || !section.trim() ? null : section.trim(),
        normalizedSemester,
        normalizedYear,
        req.user.id
      ]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Student profile not found' });
    }

    const profile = result.rows[0];
    if (profile.section === null || profile.semester === null) {
      const record = await db.query(
        `SELECT ar.section, ar.semester
         FROM users u
         LEFT JOIN authorized_records ar ON ar.id = u.record_id
         WHERE u.id = $1`,
        [req.user.id]
      );
      profile.section = profile.section || record.rows[0].section;
      profile.semester = profile.semester || record.rows[0].semester;
    }
    return res.json(profile);
  } catch (error) {
    console.error('Student Profile Update Error:', error);
    if (error.code === '23505') {
      return res.status(409).json({ error: 'Username is already in use' });
    }
    return res.status(500).json({ error: 'Failed to update student profile' });
  }
};

exports.updateAvatar = async (req, res) => {
  if (!req.file || !isValidImage(req.file)) {
    return res.status(400).json({ error: 'Upload a valid JPEG, PNG, GIF, or WebP image' });
  }

  let uploadedAsset;
  try {
    uploadedAsset = await uploadBuffer(req.file, 'campusconnect/profiles', 'image');
    const result = await db.query(
      `UPDATE users
       SET avatar_url = $1
       WHERE id = $2 AND is_active = TRUE
       RETURNING id, username, role, avatar_url`,
      [uploadedAsset.secure_url, req.user.id]
    );
    if (result.rowCount === 0) {
      await deleteAsset(uploadedAsset, 'image');
      return res.status(404).json({ error: 'Profile not found' });
    }
    return res.json(result.rows[0]);
  } catch (error) {
    console.error('Profile Picture Update Error:', error);
    if (uploadedAsset) {
      try {
        await deleteAsset(uploadedAsset, 'image');
      } catch (cleanupError) {
        console.error('Failed to clean up uploaded profile picture:', cleanupError);
      }
    }
    return res.status(500).json({ error: 'Failed to update profile picture' });
  }
};
