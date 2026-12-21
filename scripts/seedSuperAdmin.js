require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../src/models/User');

(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  const email = process.env.SUPER_ADMIN_EMAIL.toLowerCase();
  let u = await User.findOne({ email });
  if (u) console.log('Super admin already exists:', email);
  else {
    u = await User.create({ name: process.env.SUPER_ADMIN_NAME, email, phone: process.env.SUPER_ADMIN_PHONE, role: 'super_admin', isProfileComplete: true });
    console.log('✅ Super admin created:', email);
  }
  await mongoose.disconnect();
})();
