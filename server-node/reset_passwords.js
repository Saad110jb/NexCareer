const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

async function resetPasswords() {
  await mongoose.connect('mongodb://localhost:27017/nexcareer_db');
  const hash = await bcrypt.hash('password123', 10);

  const result = await mongoose.connection.collection('users').updateMany(
    {},
    {
      $set: {
        passwordHash: hash,
        isApproved: true,
        loginAttempts: 0
      },
      $unset: {
        lockUntil: ''
      }
    }
  );

  console.log(`Successfully reset passwords to "password123" for ${result.modifiedCount} accounts!`);
  process.exit(0);
}

resetPasswords().catch(console.error);
