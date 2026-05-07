import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import pkg from 'pg';
import { randomUUID } from 'crypto';
import { v2 as cloudinary } from 'cloudinary';
import multer from 'multer';

dotenv.config();

const { Pool } = pkg;
const app = express();
const PORT = process.env.PORT || 5000;
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;

const CLOUDINARY_CLOUD_NAME = process.env.CLOUDINARY_CLOUD_NAME;
const CLOUDINARY_API_KEY = process.env.CLOUDINARY_API_KEY;
const CLOUDINARY_API_SECRET = process.env.CLOUDINARY_API_SECRET;

const cloudinaryConfigured = Boolean(
  CLOUDINARY_CLOUD_NAME && CLOUDINARY_API_KEY && CLOUDINARY_API_SECRET
);

if (cloudinaryConfigured) {
  cloudinary.config({
    cloud_name: CLOUDINARY_CLOUD_NAME,
    api_key: CLOUDINARY_API_KEY,
    api_secret: CLOUDINARY_API_SECRET,
  });
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 25 * 1024 * 1024,
  },
});

const allowedOrigins = (process.env.CLIENT_URLS || process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean);

const localhostOriginPattern = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;

const isAllowedOrigin = (origin) => {
  if (!origin) return true;
  if (allowedOrigins.includes(origin)) return true;
  if (localhostOriginPattern.test(origin)) return true;
  if (origin.startsWith('chrome-extension://')) return true;
  return false;
};

app.use(
  cors({
    origin(origin, callback) {
      if (isAllowedOrigin(origin)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
  })
);
app.use(express.json());

// Backward compatibility: if a client calls legacy paths without /api,
// rewrite known endpoints to /api/* so deployed apps do not hard-fail.
const legacyApiPrefixes = ['/health', '/db-ping', '/config', '/businesses', '/profile', '/messages', '/appointments'];

app.use((req, _res, next) => {
  if (req.path.startsWith('/api/')) {
    next();
    return;
  }

  const isLegacyApiPath = legacyApiPrefixes.some((prefix) => req.path === prefix || req.path.startsWith(`${prefix}/`));
  if (isLegacyApiPath) {
    req.url = `/api${req.url}`;
  }

  next();
});

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false,
  },
});

const ensureProfileTable = async () => {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS user_profiles (
      email TEXT PRIMARY KEY,
      auth_user_id TEXT NOT NULL,
      account_type TEXT NOT NULL DEFAULT 'customer',
      display_name TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      bio TEXT NOT NULL DEFAULT '',
      date_of_birth TEXT NOT NULL DEFAULT '',
      avatar_url TEXT NOT NULL DEFAULT '',
      business_name TEXT NOT NULL DEFAULT '',
      business_type TEXT NOT NULL DEFAULT '',
      business_description TEXT NOT NULL DEFAULT '',
      business_phone TEXT NOT NULL DEFAULT '',
      business_address TEXT NOT NULL DEFAULT '',
      business_website TEXT NOT NULL DEFAULT '',
      business_registration_number TEXT NOT NULL DEFAULT '',
      preferences JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await pool.query(`ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS account_type TEXT NOT NULL DEFAULT 'customer'`);
  await pool.query(`ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS business_name TEXT NOT NULL DEFAULT ''`);
  await pool.query(`ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS business_type TEXT NOT NULL DEFAULT ''`);
  await pool.query(`ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS business_description TEXT NOT NULL DEFAULT ''`);
  await pool.query(`ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS business_phone TEXT NOT NULL DEFAULT ''`);
  await pool.query(`ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS business_address TEXT NOT NULL DEFAULT ''`);
  await pool.query(`ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS business_website TEXT NOT NULL DEFAULT ''`);
  await pool.query(`ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS business_registration_number TEXT NOT NULL DEFAULT ''`);
};

const ensureMessagesTable = async () => {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS chat_messages (
      id TEXT PRIMARY KEY,
      sender_id TEXT NOT NULL,
      sender_name TEXT NOT NULL DEFAULT '',
      receiver_id TEXT NOT NULL,
      receiver_name TEXT NOT NULL DEFAULT '',
      message TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'text',
      is_read BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await pool.query(`ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS id TEXT`);
  await pool.query(`ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS sender_id TEXT`);
  await pool.query(`ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS sender_name TEXT NOT NULL DEFAULT ''`);
  await pool.query(`ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS receiver_id TEXT`);
  await pool.query(`ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS receiver_name TEXT NOT NULL DEFAULT ''`);
  await pool.query(`ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS message TEXT NOT NULL DEFAULT ''`);
  await pool.query(`ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS type TEXT NOT NULL DEFAULT 'text'`);
  await pool.query(`ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS is_read BOOLEAN NOT NULL DEFAULT FALSE`);
  await pool.query(`ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`);
  await pool.query(`ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS public_id TEXT`);

  const idTypeResult = await pool.query(`
    SELECT data_type
    FROM information_schema.columns
    WHERE table_name = 'chat_messages' AND column_name = 'id'
    LIMIT 1
  `);

  const idType = idTypeResult.rows[0]?.data_type;
  if (idType && idType !== 'text') {
    await pool.query(`ALTER TABLE chat_messages ALTER COLUMN id DROP DEFAULT`);
    await pool.query(`ALTER TABLE chat_messages ALTER COLUMN id TYPE TEXT USING id::text`);
  }

  const senderTypeResult = await pool.query(`
    SELECT data_type
    FROM information_schema.columns
    WHERE table_name = 'chat_messages' AND column_name = 'sender_id'
    LIMIT 1
  `);

  const senderType = senderTypeResult.rows[0]?.data_type;
  if (senderType && senderType !== 'text') {
    await pool.query(`
      DO $$
      DECLARE pol RECORD;
      BEGIN
        FOR pol IN
          SELECT policyname
          FROM pg_policies
          WHERE schemaname = 'public' AND tablename = 'chat_messages'
        LOOP
          EXECUTE format('DROP POLICY IF EXISTS %I ON chat_messages', pol.policyname);
        END LOOP;
      END
      $$;
    `);

    await pool.query(`ALTER TABLE chat_messages ALTER COLUMN sender_id TYPE TEXT USING sender_id::text`);
  }

  const receiverTypeResult = await pool.query(`
    SELECT data_type
    FROM information_schema.columns
    WHERE table_name = 'chat_messages' AND column_name = 'receiver_id'
    LIMIT 1
  `);

  const receiverType = receiverTypeResult.rows[0]?.data_type;
  if (receiverType && receiverType !== 'text') {
    await pool.query(`
      DO $$
      DECLARE pol RECORD;
      BEGIN
        FOR pol IN
          SELECT policyname
          FROM pg_policies
          WHERE schemaname = 'public' AND tablename = 'chat_messages'
        LOOP
          EXECUTE format('DROP POLICY IF EXISTS %I ON chat_messages', pol.policyname);
        END LOOP;
      END
      $$;
    `);

    await pool.query(`ALTER TABLE chat_messages ALTER COLUMN receiver_id TYPE TEXT USING receiver_id::text`);
  }

  await pool.query(`
    DO $$
    BEGIN
      IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_name = 'chat_messages' AND column_name = 'thread_id'
      ) THEN
        EXECUTE 'ALTER TABLE chat_messages ALTER COLUMN thread_id DROP NOT NULL';
      END IF;

      IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_name = 'chat_messages' AND column_name = 'body'
      ) THEN
        EXECUTE 'ALTER TABLE chat_messages ALTER COLUMN body DROP NOT NULL';
      END IF;

      IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_name = 'chat_messages' AND column_name = 'kind'
      ) THEN
        EXECUTE 'ALTER TABLE chat_messages ALTER COLUMN kind DROP NOT NULL';
      END IF;
    END
    $$;
  `);

  await pool.query(`ALTER TABLE chat_messages DROP CONSTRAINT IF EXISTS chat_messages_sender_id_fkey`);
  await pool.query(`ALTER TABLE chat_messages DROP CONSTRAINT IF EXISTS chat_messages_thread_id_fkey`);

  await pool.query(`CREATE INDEX IF NOT EXISTS idx_chat_messages_sender ON chat_messages(sender_id)`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_chat_messages_receiver ON chat_messages(receiver_id)`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_chat_messages_created_at ON chat_messages(created_at DESC)`);
};

const ensureAppointmentsTable = async () => {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS appointments (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      user_name TEXT NOT NULL DEFAULT '',
      business_id TEXT NOT NULL,
      business_name TEXT NOT NULL DEFAULT '',
      service TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      queue_position INTEGER NOT NULL DEFAULT 1,
      appointment_at TIMESTAMPTZ NOT NULL,
      accepted_at TIMESTAMPTZ,
      declined_at TIMESTAMPTZ,
      completed_at TIMESTAMPTZ,
      review_rating INTEGER,
      review_comment TEXT NOT NULL DEFAULT '',
      review_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  // Legacy schema compatibility columns still present on some deployments.
  await pool.query(`ALTER TABLE appointments ADD COLUMN IF NOT EXISTS customer_id TEXT`);
  await pool.query(`ALTER TABLE appointments ADD COLUMN IF NOT EXISTS provider_id TEXT`);
  await pool.query(`ALTER TABLE appointments ADD COLUMN IF NOT EXISTS starts_at TIMESTAMPTZ`);
  await pool.query(`ALTER TABLE appointments ADD COLUMN IF NOT EXISTS ends_at TIMESTAMPTZ`);
  await pool.query(`ALTER TABLE appointments ADD COLUMN IF NOT EXISTS service_id UUID`);

  // Legacy deployments can have strict constraints that conflict with auth-id based flows.
  await pool.query(`ALTER TABLE appointments DROP CONSTRAINT IF EXISTS appointments_business_id_fkey`);
  await pool.query(`ALTER TABLE appointments DROP CONSTRAINT IF EXISTS appointments_customer_id_fkey`);
  await pool.query(`ALTER TABLE appointments DROP CONSTRAINT IF EXISTS appointments_service_id_fkey`);

  await pool.query(`ALTER TABLE appointments ALTER COLUMN starts_at DROP NOT NULL`);
  await pool.query(`ALTER TABLE appointments ALTER COLUMN ends_at DROP NOT NULL`);
  await pool.query(`ALTER TABLE appointments ALTER COLUMN customer_id DROP NOT NULL`);

  // Ensure all columns exist with proper types
  const columnChecks = [
    { name: 'user_id', type: 'UUID', default: null },
    { name: 'user_name', type: 'TEXT', default: "''" },
    { name: 'business_id', type: 'UUID', default: null },
    { name: 'business_name', type: 'TEXT', default: "''" },
    { name: 'service', type: 'TEXT', default: "''" },
    { name: 'notes', type: 'TEXT', default: "''" },
    { name: 'status', type: 'TEXT', default: "'pending'" },
    { name: 'queue_position', type: 'INTEGER', default: '1' },
    { name: 'starts_at', type: 'TIMESTAMPTZ', default: null },
    { name: 'ends_at', type: 'TIMESTAMPTZ', default: null },
    { name: 'service_id', type: 'UUID', default: null },
    { name: 'appointment_at', type: 'TIMESTAMPTZ', default: null },
    { name: 'accepted_at', type: 'TIMESTAMPTZ', default: null },
    { name: 'declined_at', type: 'TIMESTAMPTZ', default: null },
    { name: 'completed_at', type: 'TIMESTAMPTZ', default: null },
    { name: 'review_rating', type: 'INTEGER', default: null },
    { name: 'review_comment', type: 'TEXT', default: "''" },
    { name: 'review_at', type: 'TIMESTAMPTZ', default: null },
    { name: 'created_at', type: 'TIMESTAMPTZ', default: 'NOW()' },
    { name: 'updated_at', type: 'TIMESTAMPTZ', default: 'NOW()' },
  ];

  for (const col of columnChecks) {
    const existsResult = await pool.query(
      `
        SELECT column_name, data_type
        FROM information_schema.columns
        WHERE table_name = 'appointments' AND column_name = $1
      `,
      [col.name]
    );

    if (existsResult.rows.length === 0) {
      // Column doesn't exist, add it
      const defaultClause = col.default ? `DEFAULT ${col.default}` : '';
      const notNullClause = ['user_id', 'user_name', 'business_id', 'business_name', 'service', 'notes', 'status', 'queue_position', 'created_at', 'updated_at'].includes(col.name) ? 'NOT NULL' : '';
      await pool.query(`ALTER TABLE appointments ADD COLUMN ${col.name} ${col.type} ${notNullClause} ${defaultClause}`);
    } else {
      // Column exists, check type
      const currentType = existsResult.rows[0].data_type;
      const targetType = col.type === 'UUID' ? 'uuid' : col.type.toLowerCase();
      
      if (!currentType.toLowerCase().includes(targetType)) {
        // Type mismatch (e.g., user_id is UUID but we want TEXT or vice versa)
        // For UUID columns, just cast properly in queries rather than migration
        if ((col.name === 'user_id' || col.name === 'business_id') && currentType.toLowerCase() === 'uuid') {
          // Database already has UUID type, no schema change needed - queries will use ::uuid cast
          continue;
        }
      }
    }
  }

  await pool.query(`CREATE INDEX IF NOT EXISTS idx_appointments_user ON appointments(user_id)`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_appointments_business ON appointments(business_id)`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_appointments_customer ON appointments(customer_id)`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_appointments_provider ON appointments(provider_id)`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_appointments_status ON appointments(status)`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_appointments_time ON appointments(appointment_at DESC)`);
};

const normalizeAppointmentRow = (row) => ({
  id: row.id,
  userId: row.user_id || row.customer_id,
  userName: row.user_name,
  businessId: row.business_id || row.provider_id,
  businessName: row.business_name,
  service: row.service,
  notes: row.notes,
  status: row.status,
  queuePosition: row.queue_position,
  appointmentDate: row.appointment_at || row.starts_at,
  acceptedAt: row.accepted_at,
  declinedAt: row.declined_at,
  completedAt: row.completed_at,
  startsAt: row.starts_at || row.appointment_at,
  endsAt: row.ends_at || null,
  review: row.review_rating
    ? {
        rating: row.review_rating,
        comment: row.review_comment || '',
      }
    : null,
  reviewAt: row.review_at,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const syncCompletedAppointments = async () => {
  await pool.query(
    `
      UPDATE appointments
      SET status = 'completed'::appointment_status,
          completed_at = COALESCE(completed_at, NOW()),
          updated_at = NOW()
      WHERE status = 'confirmed'::appointment_status
        AND appointment_at <= NOW()
    `
  );
};

const getAccountTypeByAuthUserId = async (authUserId) => {
  const result = await pool.query(
    `SELECT account_type FROM user_profiles WHERE auth_user_id = $1 LIMIT 1`,
    [authUserId]
  );
  return result.rows[0]?.account_type || 'customer';
};

const buildDefaultProfile = (authUser) => ({
  email: authUser.email || '',
  auth_user_id: authUser.id,
  account_type: authUser.user_metadata?.account_type || 'customer',
  display_name:
    authUser.user_metadata?.display_name ||
    authUser.user_metadata?.full_name ||
    authUser.user_metadata?.name ||
    authUser.email || '',
  phone: authUser.user_metadata?.phone || '',
  address: '',
  bio: '',
  date_of_birth: '',
  avatar_url:
    authUser.user_metadata?.avatar_url ||
    authUser.user_metadata?.picture ||
    '',
  business_name: authUser.user_metadata?.business_name || '',
  business_type: authUser.user_metadata?.business_type || '',
  business_description: authUser.user_metadata?.business_description || '',
  business_phone: authUser.user_metadata?.business_phone || '',
  business_address: authUser.user_metadata?.business_address || '',
  business_website: authUser.user_metadata?.business_website || '',
  business_registration_number: authUser.user_metadata?.business_registration_number || '',
  preferences: {
    notifications: false,
    emailUpdates: true,
    smsUpdates: false,
    language: 'en',
    theme: 'auto',
  },
});

const normalizeProfileRow = (row, authUser) => ({
  email: row.email,
  accountType: row.account_type,
  displayName: row.display_name,
  phone: row.phone,
  address: row.address,
  bio: row.bio,
  dateOfBirth: row.date_of_birth,
  avatarUrl: row.avatar_url,
  businessName: row.business_name,
  businessType: row.business_type,
  businessDescription: row.business_description,
  businessPhone: row.business_phone,
  businessAddress: row.business_address,
  businessWebsite: row.business_website,
  businessRegistrationNumber: row.business_registration_number,
  preferences: row.preferences || {},
  authUserId: row.auth_user_id,
  metadata: {
    creationTime: authUser.created_at || row.created_at,
  },
});

const getSupabaseUser = async (accessToken) => {
  if (!accessToken) {
    const error = new Error('Missing access token');
    error.statusCode = 401;
    throw error;
  }

  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    const error = new Error('Supabase auth not configured on server');
    error.statusCode = 500;
    throw error;
  }

  const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    const error = new Error('Unauthorized');
    error.statusCode = 401;
    throw error;
  }

  return response.json();
};

const upsertProfileForUser = async (authUser, updates = {}) => {
  const defaults = buildDefaultProfile(authUser);
  const existingResult = await pool.query('SELECT * FROM user_profiles WHERE email = $1', [authUser.email]);
  const existingProfile = existingResult.rows[0];

  const mergedProfile = {
    ...defaults,
    ...(existingProfile || {}),
    ...updates,
    email: authUser.email,
    auth_user_id: authUser.id,
    account_type: updates.account_type || existingProfile?.account_type || defaults.account_type,
    preferences: {
      ...defaults.preferences,
      ...(existingProfile?.preferences || {}),
      ...(updates.preferences || {}),
    },
  };

  const result = await pool.query(
    `
      INSERT INTO user_profiles (
        email,
        auth_user_id,
        account_type,
        display_name,
        phone,
        address,
        bio,
        date_of_birth,
        avatar_url,
        business_name,
        business_type,
        business_description,
        business_phone,
        business_address,
        business_website,
        business_registration_number,
        preferences,
        created_at,
        updated_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17::jsonb, COALESCE((SELECT created_at FROM user_profiles WHERE email = $1), NOW()), NOW())
      ON CONFLICT (email) DO UPDATE SET
        auth_user_id = EXCLUDED.auth_user_id,
        account_type = EXCLUDED.account_type,
        display_name = EXCLUDED.display_name,
        phone = EXCLUDED.phone,
        address = EXCLUDED.address,
        bio = EXCLUDED.bio,
        date_of_birth = EXCLUDED.date_of_birth,
        avatar_url = EXCLUDED.avatar_url,
        business_name = EXCLUDED.business_name,
        business_type = EXCLUDED.business_type,
        business_description = EXCLUDED.business_description,
        business_phone = EXCLUDED.business_phone,
        business_address = EXCLUDED.business_address,
        business_website = EXCLUDED.business_website,
        business_registration_number = EXCLUDED.business_registration_number,
        preferences = EXCLUDED.preferences,
        updated_at = NOW()
      RETURNING *
    `,
    [
      mergedProfile.email,
      mergedProfile.auth_user_id,
      mergedProfile.account_type,
      mergedProfile.display_name,
      mergedProfile.phone,
      mergedProfile.address,
      mergedProfile.bio,
      mergedProfile.date_of_birth,
      mergedProfile.avatar_url,
      mergedProfile.business_name,
      mergedProfile.business_type,
      mergedProfile.business_description,
      mergedProfile.business_phone,
      mergedProfile.business_address,
      mergedProfile.business_website,
      mergedProfile.business_registration_number,
      JSON.stringify(mergedProfile.preferences),
    ]
  );

  return normalizeProfileRow(result.rows[0], authUser);
};

app.get('/api/health', async (req, res) => {
  const checkDb = req.query.deep === 'true';
  let dbStatus = 'skipped';

  if (checkDb) {
    try {
      await pool.query('SELECT 1');
      dbStatus = 'ok';
    } catch (error) {
      dbStatus = 'error';
      return res.status(500).json({
        ok: false,
        service: 'queue-away-backend',
        db: dbStatus,
        error: error.message,
      });
    }
  }

  res.json({
    ok: true,
    service: 'queue-away-backend',
    db: dbStatus,
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/db-ping', async (_req, res) => {
  try {
    const result = await pool.query('SELECT NOW() AS now');
    res.json({ ok: true, dbTime: result.rows[0].now });
  } catch (error) {
    res.status(500).json({
      ok: false,
      message: 'Database connection failed',
      error: error.message,
    });
  }
});

app.get('/api/config', (_req, res) => {
  res.json({
    ok: true,
    cloudinaryConfigured,
  });
});

app.post('/api/messages/upload', upload.single('file'), async (req, res) => {
  try {
    const accessToken = req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice('Bearer '.length)
      : null;

    await getSupabaseUser(accessToken);

    if (!cloudinaryConfigured) {
      return res.status(500).json({
        ok: false,
        message: 'Cloudinary is not configured on backend',
      });
    }

    const file = req.file;
    if (!file) {
      return res.status(400).json({
        ok: false,
        message: 'File is required',
      });
    }

    const isImage = file.mimetype.startsWith('image/');
    const isVideo = file.mimetype.startsWith('video/');

    if (!isImage && !isVideo) {
      return res.status(400).json({
        ok: false,
        message: 'Only image and video uploads are supported',
      });
    }

    const dataUri = `data:${file.mimetype};base64,${file.buffer.toString('base64')}`;

    const result = await cloudinary.uploader.upload(dataUri, {
      folder: 'queue-away/chat',
      resource_type: isVideo ? 'video' : 'image',
    });

    res.json({
      ok: true,
      media: {
        url: result.secure_url,
        publicId: result.public_id,
        type: isVideo ? 'video' : 'image',
        bytes: result.bytes,
      },
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      ok: false,
      message: error.message || 'Failed to upload media',
    });
  }
});

app.get('/api/businesses', async (_req, res) => {
  try {
    const result = await pool.query(
      `
        WITH appointment_stats AS (
          SELECT
            business_id::text AS business_id,
            COUNT(*) AS total_requests,
            COUNT(*) FILTER (WHERE status = 'completed'::appointment_status) AS completed_count,
            COUNT(*) FILTER (WHERE status IN ('cancelled'::appointment_status, 'no_show'::appointment_status)) AS cancelled_count,
            COUNT(*) FILTER (WHERE status = 'pending'::appointment_status) AS pending_count,
            COUNT(*) FILTER (WHERE status IN ('confirmed'::appointment_status, 'in_progress'::appointment_status)) AS active_count,
            AVG(
              CASE
                WHEN accepted_at IS NOT NULL THEN EXTRACT(EPOCH FROM (accepted_at - created_at)) / 60.0
                WHEN declined_at IS NOT NULL THEN EXTRACT(EPOCH FROM (declined_at - created_at)) / 60.0
                ELSE NULL
              END
            ) AS avg_response_minutes,
            AVG(
              CASE
                WHEN completed_at IS NOT NULL AND accepted_at IS NOT NULL
                THEN EXTRACT(EPOCH FROM (completed_at - accepted_at)) / 60.0
                ELSE NULL
              END
            ) AS avg_service_minutes,
            AVG(review_rating::float) FILTER (WHERE review_rating IS NOT NULL) AS avg_rating
          FROM appointments
          GROUP BY business_id::text
        )
        SELECT
          p.email,
          p.auth_user_id,
          p.display_name,
          p.business_name,
          p.business_type,
          p.business_description,
          p.business_phone,
          p.business_address,
          p.business_website,
          p.business_registration_number,
          p.avatar_url,
          p.address,
          p.phone,
          p.updated_at,
          COALESCE(s.total_requests, 0) AS total_requests,
          COALESCE(s.completed_count, 0) AS completed_count,
          COALESCE(s.cancelled_count, 0) AS cancelled_count,
          COALESCE(s.pending_count, 0) AS pending_count,
          COALESCE(s.active_count, 0) AS active_count,
          COALESCE(ROUND(s.avg_response_minutes), 0) AS avg_response_minutes,
          COALESCE(ROUND(s.avg_service_minutes), 20) AS avg_service_minutes,
          COALESCE(ROUND(s.avg_rating::numeric, 1), 0) AS avg_rating
        FROM user_profiles p
        LEFT JOIN appointment_stats s ON s.business_id = p.auth_user_id
        WHERE p.account_type = 'business'
        ORDER BY p.updated_at DESC
      `
    );

    res.json({
      ok: true,
      businesses: result.rows.map((row) => {
        const totalRequests = Number(row.total_requests) || 0;
        const completedCount = Number(row.completed_count) || 0;
        const cancelledCount = Number(row.cancelled_count) || 0;
        const completionRate = totalRequests > 0 ? Math.round((completedCount / totalRequests) * 100) : 0;
        const cancellationRate = totalRequests > 0 ? Math.round((cancelledCount / totalRequests) * 100) : 0;
        const responseMinutes = Number(row.avg_response_minutes) || 0;
        const reliabilityScore = Math.max(
          40,
          Math.min(
            98,
            Math.round(
              completionRate * 0.6 +
                (100 - cancellationRate) * 0.25 +
                Math.max(0, 100 - Math.min(responseMinutes, 90)) * 0.15
            )
          )
        );

        return {
          email: row.email,
          ownerId: row.auth_user_id,
          name: row.business_name || row.display_name,
          businessType: row.business_type || '',
          description: row.business_description || '',
          phone: row.business_phone || row.phone || '',
          address: row.business_address || row.address || '',
          website: row.business_website || '',
          registrationNumber: row.business_registration_number || '',
          avatarUrl: row.avatar_url || '',
          ownerName: row.display_name || '',
          updatedAt: row.updated_at,
          metrics: {
            totalRequests,
            completedCount,
            cancelledCount,
            pendingCount: Number(row.pending_count) || 0,
            activeCount: Number(row.active_count) || 0,
            avgResponseMinutes: responseMinutes,
            avgServiceMinutes: Number(row.avg_service_minutes) || 20,
            avgRating: Number(row.avg_rating) || 0,
            completionRate,
            cancellationRate,
            reliabilityScore,
          },
        };
      }),
    });
  } catch (error) {
    res.status(500).json({
      ok: false,
      message: 'Failed to load businesses',
      error: error.message,
    });
  }
});

app.get('/api/profile/me', async (req, res) => {
  try {
    const accessToken = req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice('Bearer '.length)
      : null;

    const authUser = await getSupabaseUser(accessToken);
    const profile = await upsertProfileForUser(authUser);

    res.json({ ok: true, profile });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      ok: false,
      message: error.message || 'Failed to load profile',
    });
  }
});

app.put('/api/profile/me', async (req, res) => {
  try {
    const accessToken = req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice('Bearer '.length)
      : null;

    const authUser = await getSupabaseUser(accessToken);
    const updates = {
      account_type: req.body.accountType,
      display_name: req.body.displayName,
      phone: req.body.phone,
      address: req.body.address,
      bio: req.body.bio,
      date_of_birth: req.body.dateOfBirth,
      avatar_url: req.body.avatarUrl,
      business_name: req.body.businessName,
      business_type: req.body.businessType,
      business_description: req.body.businessDescription,
      business_phone: req.body.businessPhone,
      business_address: req.body.businessAddress,
      business_website: req.body.businessWebsite,
      business_registration_number: req.body.businessRegistrationNumber,
      preferences: req.body.preferences,
    };

    const profile = await upsertProfileForUser(authUser, updates);

    res.json({ ok: true, profile });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      ok: false,
      message: error.message || 'Failed to save profile',
    });
  }
});

app.get('/api/messages/chats', async (req, res) => {
  try {
    const accessToken = req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice('Bearer '.length)
      : null;

    const authUser = await getSupabaseUser(accessToken);

    const result = await pool.query(
      `
        SELECT *
        FROM chat_messages
        WHERE sender_id = $1 OR receiver_id = $1
        ORDER BY created_at DESC
      `,
      [authUser.id]
    );

    const chatMap = new Map();

    result.rows.forEach((row) => {
      const otherId = row.sender_id === authUser.id ? row.receiver_id : row.sender_id;
      const otherName = row.sender_id === authUser.id ? row.receiver_name : row.sender_name;
      const chatId = [authUser.id, otherId].sort().join('_');

      if (!chatMap.has(chatId)) {
        const previewMessage = row.type === 'image'
          ? 'Photo'
          : row.type === 'video'
            ? 'Video'
            : row.message || '[empty message]';

        chatMap.set(chatId, {
          id: chatId,
          businessId: otherId,
          businessName: otherName || `Business ${String(otherId).slice(0, 8)}`,
          lastMessage: previewMessage,
          lastMessageTime: row.created_at,
          unreadCount: 0,
        });
      }

      if (row.receiver_id === authUser.id && !row.is_read) {
        const existing = chatMap.get(chatId);
        existing.unreadCount += 1;
      }
    });

    res.json({
      ok: true,
      chats: Array.from(chatMap.values()),
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      ok: false,
      message: error.message || 'Failed to load chats',
    });
  }
});

app.get('/api/messages/thread/:otherUserId', async (req, res) => {
  try {
    const accessToken = req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice('Bearer '.length)
      : null;

    const authUser = await getSupabaseUser(accessToken);
    const { otherUserId } = req.params;

    const result = await pool.query(
      `
        SELECT id, sender_id, sender_name, receiver_id, receiver_name, message, type, public_id, is_read, created_at
        FROM chat_messages
        WHERE (sender_id = $1 AND receiver_id = $2)
           OR (sender_id = $2 AND receiver_id = $1)
        ORDER BY created_at ASC
      `,
      [authUser.id, otherUserId]
    );

    res.json({
      ok: true,
      messages: result.rows.map((row) => ({
        id: row.id,
        senderId: row.sender_id,
        senderName: row.sender_name,
        receiverId: row.receiver_id,
        receiverName: row.receiver_name,
        message: row.message,
        type: row.type,
        publicId: row.public_id,
        read: row.is_read,
        timestamp: row.created_at,
      })),
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      ok: false,
      message: error.message || 'Failed to load messages',
    });
  }
});

app.post('/api/messages/thread/:otherUserId/read', async (req, res) => {
  try {
    const accessToken = req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice('Bearer '.length)
      : null;

    const authUser = await getSupabaseUser(accessToken);
    const { otherUserId } = req.params;

    await pool.query(
      `
        UPDATE chat_messages
        SET is_read = TRUE
        WHERE sender_id = $1
          AND receiver_id = $2
          AND is_read = FALSE
      `,
      [otherUserId, authUser.id]
    );

    res.json({ ok: true });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      ok: false,
      message: error.message || 'Failed to mark messages as read',
    });
  }
});

app.post('/api/messages', async (req, res) => {
  try {
    const accessToken = req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice('Bearer '.length)
      : null;

    const authUser = await getSupabaseUser(accessToken);

    const senderId = authUser.id;
    const senderName = req.body.senderName || authUser.email || 'User';
    const receiverId = req.body.receiverId;
    const receiverName = req.body.receiverName || 'Business';
    const message = String(req.body.message || '').trim();
    const type = req.body.type || 'text';
    const publicId = req.body.publicId || null;

    if (!receiverId || !message) {
      return res.status(400).json({ ok: false, message: 'receiverId and message are required' });
    }

    const id = randomUUID();

    await pool.query(
      `
        INSERT INTO chat_messages (
          id,
          sender_id,
          sender_name,
          receiver_id,
          receiver_name,
          message,
          type,
          public_id,
          is_read,
          created_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, FALSE, NOW())
      `,
      [id, senderId, senderName, receiverId, receiverName, message, type, publicId]
    );

    res.json({
      ok: true,
      message: {
        id,
        senderId,
        senderName,
        receiverId,
        receiverName,
        message,
        type,
        publicId,
        read: false,
        timestamp: new Date().toISOString(),
      },
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      ok: false,
      message: error.message || 'Failed to send message',
    });
  }
});

app.delete('/api/messages/:messageId', async (req, res) => {
  try {
    const accessToken = req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice('Bearer '.length)
      : null;

    const authUser = await getSupabaseUser(accessToken);
    const { messageId } = req.params;

    const messageResult = await pool.query(
      `
        SELECT sender_id, public_id
        FROM chat_messages
        WHERE id = $1
      `,
      [messageId]
    );

    if (messageResult.rows.length === 0) {
      return res.status(404).json({ ok: false, message: 'Message not found' });
    }

    const messageRow = messageResult.rows[0];
    if (messageRow.sender_id !== authUser.id) {
      return res.status(403).json({ ok: false, message: 'Not authorized to delete this message' });
    }

    if (messageRow.public_id && cloudinaryConfigured) {
      try {
        await cloudinary.uploader.destroy(messageRow.public_id, {
          resource_type: 'auto',
        });
      } catch (cloudinaryError) {
        console.error('Failed to delete from Cloudinary:', cloudinaryError);
      }
    }

    await pool.query(
      `
        DELETE FROM chat_messages
        WHERE id = $1
      `,
      [messageId]
    );

    res.json({ ok: true });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      ok: false,
      message: error.message || 'Failed to delete message',
    });
  }
});

app.get('/api/appointments', async (req, res) => {
  try {
    const accessToken = req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice('Bearer '.length)
      : null;

    const authUser = await getSupabaseUser(accessToken);
    await syncCompletedAppointments();

    const result = await pool.query(
      `
        SELECT *
        FROM appointments
        WHERE user_id::text = $1
           OR business_id::text = $1
           OR customer_id::text = $1
           OR provider_id::text = $1
        ORDER BY appointment_at DESC
      `,
      [authUser.id]
    );

    res.json({
      ok: true,
      appointments: result.rows.map(normalizeAppointmentRow),
    });
  } catch (error) {
    console.error('GET /api/appointments error:', error.message, error.code);
    res.status(error.statusCode || 500).json({
      ok: false,
      message: error.message || 'Failed to load appointments',
    });
  }
});

app.post('/api/appointments', async (req, res) => {
  try {
    const accessToken = req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice('Bearer '.length)
      : null;

    const authUser = await getSupabaseUser(accessToken);
    const accountType = await getAccountTypeByAuthUserId(authUser.id);

    if (accountType === 'business') {
      return res.status(403).json({ ok: false, message: 'Business accounts cannot book appointments' });
    }

    const businessId = String(req.body.businessId || '').trim();
    const businessName = String(req.body.businessName || '').trim();
    const service = String(req.body.service || '').trim();
    const notes = String(req.body.notes || '').trim();
    const appointmentDateRaw = req.body.appointmentDate;

    if (!businessId || !service || !appointmentDateRaw) {
      return res.status(400).json({ ok: false, message: 'businessId, service and appointmentDate are required' });
    }

    if (businessId === authUser.id) {
      return res.status(400).json({ ok: false, message: 'You cannot book your own business' });
    }

    const businessProfileResult = await pool.query(
      `
        SELECT account_type, display_name, business_name
        FROM user_profiles
        WHERE auth_user_id = $1
        LIMIT 1
      `,
      [businessId]
    );

    const businessProfile = businessProfileResult.rows[0];
    if (!businessProfile || businessProfile.account_type !== 'business') {
      return res.status(404).json({ ok: false, message: 'Target business account not found' });
    }

    const appointmentDate = new Date(appointmentDateRaw);
    if (Number.isNaN(appointmentDate.getTime())) {
      return res.status(400).json({ ok: false, message: 'Invalid appointmentDate' });
    }

    const id = randomUUID();
    const userName = String(req.body.userName || authUser.email || 'Customer').trim();
    const startsAt = appointmentDate.toISOString();
    const endsAt = new Date(appointmentDate.getTime() + 30 * 60 * 1000).toISOString();

    const result = await pool.query(
      `
        INSERT INTO appointments (
          id,
          user_id,
          customer_id,
          user_name,
          business_id,
          provider_id,
          business_name,
          service_id,
          service,
          notes,
          status,
          queue_position,
          starts_at,
          ends_at,
          appointment_at,
          created_at,
          updated_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, NULL, $8, $9, 'pending'::appointment_status, 1, $10, $11, $12, NOW(), NOW())
        RETURNING *
      `,
      [
        id,
        authUser.id,
        authUser.id,
        userName,
        businessId,
        businessId,
        businessName || businessProfile.business_name || businessProfile.display_name || 'Business',
        service,
        notes,
        startsAt,
        endsAt,
        startsAt,
      ]
    );

    res.json({ ok: true, appointment: normalizeAppointmentRow(result.rows[0]) });
  } catch (error) {
    console.error('POST /api/appointments error:', error.message, error.code);
    res.status(error.statusCode || 500).json({
      ok: false,
      message: error.message || 'Failed to create appointment',
    });
  }
});

app.patch('/api/appointments/:id/decision', async (req, res) => {
  try {
    const accessToken = req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice('Bearer '.length)
      : null;

    const authUser = await getSupabaseUser(accessToken);
    const decision = req.body?.decision === 'decline' ? 'decline' : 'accept';

    const existingResult = await pool.query(`SELECT * FROM appointments WHERE id::text = $1 LIMIT 1`, [req.params.id]);
    const appointment = existingResult.rows[0];

    if (!appointment) {
      return res.status(404).json({ ok: false, message: 'Appointment not found' });
    }

    const appointmentBusinessId = String(appointment.business_id || appointment.provider_id);
    if (appointmentBusinessId !== authUser.id) {
      return res.status(403).json({ ok: false, message: 'Only business owner can make this decision' });
    }

    if (!['pending', 'confirmed', 'completed'].includes(appointment.status)) {
      return res.status(400).json({ ok: false, message: 'Appointment is already closed' });
    }

    const result = await pool.query(
      `
        UPDATE appointments
        SET status = $2::appointment_status,
            accepted_at = CASE WHEN $2::text = 'confirmed' THEN NOW() ELSE accepted_at END,
            declined_at = CASE WHEN $2::text = 'cancelled' THEN NOW() ELSE declined_at END,
            completed_at = CASE WHEN $2::text = 'cancelled' THEN NULL ELSE completed_at END,
            updated_at = NOW()
        WHERE id::text = $1
        RETURNING *
      `,
      [req.params.id, decision === 'accept' ? 'confirmed' : 'cancelled']
    );

    res.json({ ok: true, appointment: normalizeAppointmentRow(result.rows[0]) });
  } catch (error) {
    console.error('PATCH /api/appointments/:id/decision error:', error.message, error.code);
    res.status(error.statusCode || 500).json({
      ok: false,
      message: error.message || 'Failed to update appointment decision',
    });
  }
});

app.patch('/api/appointments/:id/review', async (req, res) => {
  try {
    const accessToken = req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice('Bearer '.length)
      : null;

    const authUser = await getSupabaseUser(accessToken);
    await syncCompletedAppointments();

    const existingResult = await pool.query(`SELECT * FROM appointments WHERE id::text = $1 LIMIT 1`, [req.params.id]);
    const appointment = existingResult.rows[0];

    if (!appointment) {
      return res.status(404).json({ ok: false, message: 'Appointment not found' });
    }

    if (String(appointment.user_id) !== authUser.id) {
      return res.status(403).json({ ok: false, message: 'Only the customer can leave a review' });
    }

    if (appointment.status !== 'completed') {
      return res.status(400).json({ ok: false, message: 'Review can be left only after completion' });
    }

    const rating = Math.max(1, Math.min(5, Number(req.body?.rating) || 5));
    const comment = String(req.body?.comment || '').trim();

    const result = await pool.query(
      `
        UPDATE appointments
        SET review_rating = $2,
            review_comment = $3,
            review_at = NOW(),
            updated_at = NOW()
        WHERE id::text = $1
        RETURNING *
      `,
      [req.params.id, rating, comment]
    );

    res.json({ ok: true, appointment: normalizeAppointmentRow(result.rows[0]) });
  } catch (error) {
    res.status(error.statusCode || 500).json({
      ok: false,
      message: error.message || 'Failed to save review',
    });
  }
});

const startKeepAlive = () => {
  // Ping the database every 1 hour to prevent Supabase from pausing
  const INTERVAL = 60 * 60 * 1000;
  
  setInterval(async () => {
    try {
      const start = Date.now();
      await pool.query('SELECT 1');
      console.log(`[Keep-Alive] Database ping successful (${Date.now() - start}ms)`);
    } catch (error) {
      console.error('[Keep-Alive] Database ping failed:', error.message);
    }
  }, INTERVAL);
  
  console.log('[Keep-Alive] Background task started (1h interval)');
};

const startServer = async () => {
  await ensureProfileTable();
  await ensureMessagesTable();
  await ensureAppointmentsTable();

  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    startKeepAlive();
  });
};

startServer().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});