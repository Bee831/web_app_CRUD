require('dotenv').config();
const mongoose = require('mongoose');

(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  await mongoose.connection.dropDatabase();
  console.log('Database dropped:', mongoose.connection.name);
  await mongoose.disconnect();
})();