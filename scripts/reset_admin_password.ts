import mongoose from 'mongoose';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import axios from 'axios';

dotenv.config();

const uri = process.env.MONGODB_URI || '';

async function resetAdmin() {
  console.log('[1/4] Connecting to MongoDB Atlas...');
  await mongoose.connect(uri);
  const db = mongoose.connection.db!;
  console.log('[1/4] Connected successfully.');

  const newPassword = 'admin';
  const salt = await bcrypt.genSalt(12);
  const hashedPassword = await bcrypt.hash(newPassword, salt);

  console.log('[2/4] Updating admin@ecommerce.com password to "admin"...');
  const result = await db.collection('users').updateOne(
    { email: 'admin@ecommerce.com' },
    {
      $set: {
        password: hashedPassword,
        role: 'admin',
        isEmailVerified: true,
        updatedAt: new Date(),
      },
    },
    { upsert: true }
  );

  console.log('[2/4] Update result:', {
    matchedCount: result.matchedCount,
    modifiedCount: result.modifiedCount,
    upsertedId: result.upsertedId,
  });

  // Verify directly from DB
  const admin = await db.collection('users').findOne({ email: 'admin@ecommerce.com' });
  const isMatch = await bcrypt.compare(newPassword, admin?.password || '');
  console.log('[3/4] Direct DB bcrypt comparison with "admin":', isMatch ? 'PASSED (MATCH)' : 'FAILED');

  await mongoose.disconnect();

  // Test against Render live backend
  console.log('[4/4] Testing login against Render backend API (https://e-commerce-backend-4c4d.onrender.com/api/auth/login)...');
  try {
    const res = await axios.post('https://e-commerce-backend-4c4d.onrender.com/api/auth/login', {
      email: 'admin@ecommerce.com',
      password: 'admin',
    });
    console.log('[4/4] Render login response status:', res.status);
    console.log('[4/4] Render login success:', res.data?.success);
    console.log('[4/4] User role:', res.data?.data?.user?.role);
    console.log('[4/4] Token received:', !!res.data?.data?.token);
  } catch (err: any) {
    console.error('[4/4] Render login error:', err.response?.data || err.message);
  }
}

resetAdmin().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
